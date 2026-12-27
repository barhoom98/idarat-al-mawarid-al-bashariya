import json
import shutil
import tempfile
import unittest

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait


APP_URL = "http://127.0.0.1:8011/"


class OvertimeToggleTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.profile = tempfile.mkdtemp(prefix="hr-overtime-selenium-")
        options = Options()
        options.add_argument("--headless=new")
        options.add_argument("--disable-gpu")
        options.add_argument("--no-sandbox")
        options.add_argument(f"--user-data-dir={cls.profile}")
        cls.driver = webdriver.Chrome(options=options)
        cls.wait = WebDriverWait(cls.driver, 10)
        cls.driver.get(APP_URL)

        password = cls.driver.find_element(By.ID, "authPassword")
        confirm = cls.driver.find_element(By.ID, "authConfirm")
        password.send_keys("TestPassword123")
        confirm.send_keys("TestPassword123")
        cls.driver.find_element(By.CSS_SELECTOR, "#authForm button[type='submit']").click()
        cls.wait.until(lambda browser: browser.find_element(By.ID, "authScreen").get_attribute("hidden") is not None)

    @classmethod
    def tearDownClass(cls):
        cls.driver.quit()
        shutil.rmtree(cls.profile, ignore_errors=True)

    def set_test_state(self, overtime_enabled=True):
        state = {
            "employees": [{
                "id": "emp-test",
                "name": "موظف اختبار",
                "role": "موظف",
                "phone": "",
                "email": "",
                "salary": 500,
                "hourlyRate": 10,
                "status": "active",
                "initials": "مت"
            }],
            "attendance": [{
                "id": "att-test",
                "employeeId": "emp-test",
                "date": "2026-12-12",
                "checkIn": "08:30",
                "checkOut": "18:30",
                "note": "",
                "overtimeHours": 1
            }],
            "leaves": [],
            "payroll": [],
            "settings": {
                "company": "الشركة الألفية للخدمات الضريبية والمحاسبية",
                "city": "عمّان، الأردن",
                "currency": "دينار أردني",
                "overtimeEnabled": overtime_enabled,
                "overtimeMultiplier": 1.5,
                "employeeInsuranceRate": 7.5,
                "employerInsuranceRate": 14.25,
                "schedule": {
                    "0": {"start": "08:30", "end": "17:30"},
                    "1": {"start": "08:30", "end": "17:30"},
                    "2": {"start": "08:30", "end": "17:30"},
                    "3": {"start": "08:30", "end": "17:30"},
                    "4": {"start": "08:30", "end": "14:30"},
                    "5": None,
                    "6": {"start": "08:30", "end": "17:30"}
                }
            }
        }
        self.driver.execute_script(
            "localStorage.setItem(arguments[0], JSON.stringify(arguments[1]))",
            "alfiyya-hr-v1",
            state,
        )
        self.driver.refresh()
        self.wait.until(lambda browser: not browser.find_element(By.ID, "authScreen").is_displayed())

    def read_state(self):
        raw = self.driver.execute_script("return localStorage.getItem('alfiyya-hr-v1')")
        return json.loads(raw)

    def open_settings(self):
        self.driver.find_element(By.CSS_SELECTOR, "[data-page='settings']").click()

    def save_settings(self, enabled):
        self.open_settings()
        checkbox = self.driver.find_element(By.CSS_SELECTOR, "input[name='overtimeEnabled']")
        if checkbox.is_selected() != enabled:
            checkbox.click()
        self.driver.find_element(By.CSS_SELECTOR, "#settingsForm button[type='submit']").click()
        self.wait.until(lambda browser: "تم حفظ إعدادات الشركة" in browser.find_element(By.ID, "toastRegion").text)

    def test_enabled_disabled_disabled_attendance_and_payroll(self):
        self.set_test_state(overtime_enabled=True)

        self.driver.find_element(By.CSS_SELECTOR, "[data-page='payroll']").click()
        self.driver.execute_script(
            "document.getElementById('payrollMonth').value='2026-12';"
            "document.getElementById('payrollForm').requestSubmit();"
        )
        self.wait.until(lambda browser: len(json.loads(browser.execute_script(
            "return localStorage.getItem('alfiyya-hr-v1')"
        ))["payroll"]) == 1)

        enabled_state = self.read_state()
        enabled_pay = enabled_state["payroll"][0]
        self.assertEqual(enabled_pay["overtimeHours"], 1)
        self.assertEqual(enabled_pay["overtimePay"], 15)

        self.save_settings(False)
        disabled_state = self.read_state()
        disabled_attendance = disabled_state["attendance"][0]
        disabled_pay = disabled_state["payroll"][0]
        self.assertEqual(disabled_attendance["overtimeHours"], 1)
        self.assertEqual(disabled_pay["overtimeHours"], 0)
        self.assertEqual(disabled_pay["overtimePay"], 0)
        self.assertEqual(disabled_pay["overtimeDisabledSnapshot"]["overtimePay"], 15)

        self.driver.find_element(By.CSS_SELECTOR, "[data-page='reports']").click()
        disabled_report_text = self.driver.find_element(By.ID, "pageContent").text
        self.assertIn("0.00", disabled_report_text)
        self.assertIn("ساعة", disabled_report_text)

        disabled_state["payroll"] = []
        self.driver.execute_script(
            "localStorage.setItem(arguments[0], JSON.stringify(arguments[1]))",
            "alfiyya-hr-v1",
            disabled_state,
        )
        self.driver.refresh()
        self.wait.until(lambda browser: not browser.find_element(By.ID, "authScreen").is_displayed())
        self.driver.find_element(By.CSS_SELECTOR, "[data-page='payroll']").click()
        self.driver.execute_script(
            "document.getElementById('payrollMonth').value='2026-12';"
            "document.getElementById('payrollForm').requestSubmit();"
        )
        self.wait.until(lambda browser: len(json.loads(browser.execute_script(
            "return localStorage.getItem('alfiyya-hr-v1')"
        ))["payroll"]) == 1)
        payroll_when_disabled = self.read_state()["payroll"][0]
        self.assertEqual(payroll_when_disabled["overtimeHours"], 0)
        self.assertEqual(payroll_when_disabled["overtimePay"], 0)

        self.save_settings(True)
        reenabled_state = self.read_state()
        reenabled_pay = reenabled_state["payroll"][0]
        self.assertEqual(reenabled_state["attendance"][0]["overtimeHours"], 1)
        self.assertEqual(reenabled_pay["overtimeHours"], 1)
        self.assertEqual(reenabled_pay["overtimePay"], 15)
        self.driver.find_element(By.CSS_SELECTOR, "[data-page='reports']").click()
        reenabled_report_text = self.driver.find_element(By.ID, "pageContent").text
        self.assertIn("1.00", reenabled_report_text)
        self.assertIn("ساعة", reenabled_report_text)


if __name__ == "__main__":
    unittest.main()
