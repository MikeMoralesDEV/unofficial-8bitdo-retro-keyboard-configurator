import unittest

import server


class ServerValidationTests(unittest.TestCase):
    def test_valid_macro(self):
        server._validate_macro(0, 0x6D, "Copy", [{"type": 0x81, "value": 0x06}], 1)

    def test_rejects_invalid_usage(self):
        with self.assertRaises(ValueError):
            server._validate_usage("0700")

    def test_rejects_invalid_macro_step(self):
        with self.assertRaises(ValueError):
            server._validate_macro(0, 0x6D, "Bad", [{"type": 0x99, "value": 1}], 1)

    def test_rejects_invalid_macro_key(self):
        with self.assertRaises(ValueError):
            server._validate_macro(0, 0x03, "Bad", [], 1)


if __name__ == "__main__":
    unittest.main()
