import unittest,tempfile
from pathlib import Path
from wan_worker import command,readiness
class WanTest(unittest.TestCase):
    def test_argument_contract(self):
        args=command('/tmp/wan','/tmp/weights','-prompt; echo ignored','/tmp/out.mp4',121)
        self.assertIn('--prompt=-prompt; echo ignored',args)
        self.assertIn('704*1280',args)
        self.assertIn('--save_file',args)
        with self.assertRaises(ValueError):command('/tmp/wan','/tmp/weights','test','/tmp/out.mp4',120)
    def test_absent_checkpoint(self):
        with tempfile.TemporaryDirectory() as td:
            self.assertFalse(readiness(td,td)['ready'])
if __name__=='__main__':unittest.main()
