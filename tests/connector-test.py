"""Pruebas aisladas para entradas, meses y lectura de resultados del conector."""
import datetime
import tempfile
import hashlib
import runpy
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
module = runpy.run_path(str(ROOT / 'conector.py'))
expand = module['expand']
inspect_csv = module['inspect_csv']
TODAY = datetime.date(2026, 11, 30)
CATALOG = {'108047': 'SIHUAS', '4728A26A': 'CONTA M'}


class ConnectorTests(unittest.TestCase):
    def test_month_range(self):
        jobs = expand([{'code': '108047', 'from': '2024-02-29', 'to': '2024-03-01'}], CATALOG, TODAY)
        self.assertEqual([job['month'] for job in jobs], ['2024-02','2024-03'])
        self.assertEqual(jobs[1]['from'], '2024-02-29')

    def test_automatic_station(self):
        jobs = expand([{'code': '4728A26A', 'from': '2024-01-01', 'to': '2024-01-01'}], CATALOG, TODAY)
        self.assertEqual(jobs[0]['station'], 'CONTA M')

    def test_invalid_inputs(self):
        original = {'code': '108047', 'from': '2024-01-01', 'to': '2024-01-31'}
        for change in [{'code':'108047 -o'},{'code':'111111'},{'from':'2023-02-29'},
                       {'to':'2026-12-01'},{'from':'1999-12-31'},{'to':'2023-01-01'},
                       {'from':['2024-01-01']}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                expand([original | change], CATALOG, TODAY)
        with self.assertRaises(ValueError):
            expand([original, original], CATALOG, TODAY)

    def test_csv_coverage_and_original_hash(self):
        record = inspect_csv(ROOT / 'tests' / 'Sihuas-202409.csv', '2024-09')
        self.assertEqual(record['rows'],30)
        self.assertEqual(record['observedDays'],30)
        self.assertEqual(record['first'],'2024-09-01')
        self.assertEqual(record['last'],'2024-09-30')
        self.assertEqual(len(record['sha256']),64)

    def test_mixed_month_preserved(self):
        raw = 'Año;Mes;Día;Valor\n2026;1;31;0\n2026;2;1;S/D\n2026;2;28;2\n2026;3;1;3\n'.encode('utf-8')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'mixed.csv'
            path.write_bytes(raw)
            record = inspect_csv(path, '2026-02')
            self.assertEqual(record['rows'], 4)
            self.assertEqual(record['monthRows'], 2)
            self.assertEqual(record['outsideRows'], 2)
            self.assertEqual(record['days'], ['2026-02-01','2026-02-28'])
            self.assertEqual(record['outsideDays'], ['2026-01-31','2026-03-01'])
            self.assertEqual(record['fileFirst'], '2026-01-31')
            self.assertEqual(record['fileLast'], '2026-03-01')
            self.assertEqual(record['sha256'], hashlib.sha256(raw).hexdigest())
            self.assertEqual(path.read_bytes(), raw)

    def test_wrong_month_rejected(self):
        with self.assertRaises(ValueError):
            inspect_csv(ROOT / 'tests' / 'Sihuas-202409.csv', '2024-10')


if __name__ == '__main__':
    unittest.main()


