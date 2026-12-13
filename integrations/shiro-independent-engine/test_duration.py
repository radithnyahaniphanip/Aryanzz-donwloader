import unittest
from fractions import Fraction
from match_duration import timeline,batches
class DurationTest(unittest.TestCase):
    def test_batched_timelines(self):
        for seconds,n in [(99,15),(181,26),(601,86),(1,1)]:
            frames,scenes=timeline(Fraction(seconds),[{'seconds':7}]*n)
            self.assertEqual(frames,seconds*24)
            self.assertEqual(sum(s['seconds'] for s in scenes),seconds)
            self.assertTrue(all(len(b)<=20 and sum(s['seconds'] for s in b)<=180 for b in batches(scenes)))
    def test_fractional(self):
        self.assertEqual(timeline(Fraction('1.37'),[{'seconds':2}])[0],33)
    def test_capacity(self):
        with self.assertRaises(ValueError): timeline(Fraction(1801),[{'seconds':7}]*250)
    def test_not_enough_scenes(self):
        with self.assertRaises(ValueError): timeline(Fraction(99),[{'seconds':3}])
if __name__=='__main__':unittest.main()
