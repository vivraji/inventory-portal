"""Exercise backups/retention with disposable data and no Docker or provider calls."""
from datetime import datetime, timedelta, timezone
from contextlib import closing
import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('portal_remote_ops', Path(__file__).resolve().parents[1] / 'ops/remote.py')
ops = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)


class BackupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / 'data/uploads').mkdir(parents=True)
        (self.root / 'data/uploads/front.jpg').write_bytes(b'photo-front')
        (self.root / 'data/uploads/retained.jpg').write_bytes(b'retained-after-delete')
        (self.root / 'data/reports').mkdir()
        (self.root / 'data/reports/private.html').write_text('private report')
        (self.root / '.env').write_text('OPENAI_API_KEY=test-only-fake\n')
        (self.root / 'docker-compose.yml').write_text('services: {}\n')
        with closing(sqlite3.connect(self.root / 'data/inventory.db')) as con, con:
            con.execute('CREATE TABLE components(id TEXT PRIMARY KEY,quantity INTEGER,image TEXT,image_back TEXT)')
            con.execute("INSERT INTO components VALUES('id-1',5,'/uploads/front.jpg','')")

    def snapshot(self):
        with patch.object(ops, 'command', return_value='true'), patch.object(ops, 'image_id', return_value='sha256:test'):
            return ops.backup(self.root, 'daily')

    def test_online_backup_preserves_database_all_artifacts_and_private_config(self):
        snapshot = self.snapshot()
        meta, state = ops.verify(snapshot)
        self.assertEqual(state['units'], 5)
        self.assertEqual(state['photo_references'], 1)
        self.assertIn('data/uploads/retained.jpg', meta['files'])
        self.assertIn('data/reports/private.html', meta['files'])
        self.assertIn('config/.env', meta['files'])
        with closing(sqlite3.connect(self.root / 'data/inventory.db')) as con, con:
            con.execute('UPDATE components SET quantity=9')
        self.assertEqual(ops.db_state(snapshot / 'data/inventory.db')['units'], 5)
        self.assertEqual(ops.db_state(self.root / 'data/inventory.db')['units'], 9)

    def test_corruption_and_missing_artifacts_are_detected(self):
        snapshot = self.snapshot()
        path = snapshot / 'data/uploads/front.jpg'
        path.write_bytes(b'corrupted')
        with self.assertRaises(ValueError):
            ops.verify(snapshot)
        path.unlink()
        with self.assertRaises(ValueError):
            ops.verify(snapshot)

    def test_unreferenced_photo_remains_in_older_snapshot(self):
        first = self.snapshot()
        (self.root / 'data/uploads/retained.jpg').unlink()
        second = self.snapshot()
        self.assertTrue((first / 'data/uploads/retained.jpg').exists())
        self.assertFalse((second / 'data/uploads/retained.jpg').exists())
        ops.verify(first)
        ops.verify(second)

    def test_unchanged_uploads_are_shared_between_snapshots_but_never_with_live_data(self):
        first = self.snapshot()
        second = self.snapshot()
        a, b = first / 'data/uploads/front.jpg', second / 'data/uploads/front.jpg'
        self.assertEqual(a.stat().st_ino, b.stat().st_ino)
        self.assertNotEqual(a.stat().st_ino, (self.root / 'data/uploads/front.jpg').stat().st_ino)

    def test_failed_partial_snapshot_is_never_published(self):
        with patch.object(ops, 'command', return_value='true'), patch.object(ops, 'image_id', return_value='sha256:test'), patch.object(ops, 'verify', side_effect=ValueError('test failure')):
            with self.assertRaises(ValueError):
                ops.backup(self.root, 'daily')
        self.assertEqual(ops.completed(self.root / 'backups/managed'), [])
        self.assertFalse(json.loads((self.root / 'backup-status.json').read_text())['ok'])

    def test_quiesced_backup_restarts_portal_even_if_copy_fails(self):
        with patch.object(ops, 'command', return_value='true') as command, patch.object(ops, 'image_id', return_value='sha256:test'), patch.object(ops, 'wait_health'), patch.object(ops.shutil, 'copy2', side_effect=OSError('test failure')):
            with self.assertRaises(OSError):
                ops.backup(self.root, 'pre-deploy', quiesce=True)
        calls = [call.args[0] for call in command.call_args_list]
        self.assertTrue(any('stop' in call for call in calls))
        self.assertTrue(any('start' in call for call in calls))

    def test_daily_failure_before_database_copy_is_reported(self):
        with patch.object(ops, 'command', return_value='true'), patch.object(ops, 'image_id', side_effect=RuntimeError('Docker unavailable')):
            with self.assertRaises(RuntimeError):
                ops.daily(self.root)
        self.assertFalse(json.loads((self.root / 'backup-status.json').read_text())['ok'])

    def test_retention_keeps_latest_days_weeks_months_and_all_manual_snapshots(self):
        base = datetime(2026, 12, 29, tzinfo=timezone.utc)
        entries = []
        for i in range(150):
            stamp = (base - timedelta(days=i)).strftime('%Y%m%dT%H%M%SZ')
            entries.append((stamp, Path(str(i)), {'label': 'daily'}))
        entries.append(('20200101T000000Z', Path('migration'), {'label': 'migration'}))
        keep = ops.retention_keep(entries)
        self.assertTrue({Path(str(i)) for i in range(7)}.issubset(keep))
        self.assertIn(Path('migration'), keep)
        self.assertLessEqual(len(keep), 15)
        self.assertNotIn(Path('149'), keep)
        weeks = {(base - timedelta(days=int(p.name))).isocalendar()[:2] for p in keep if p.name.isdigit()}
        months = {(base - timedelta(days=int(p.name))).strftime('%Y-%m') for p in keep if p.name.isdigit()}
        self.assertGreaterEqual(len(weeks), 4)
        self.assertEqual(len(months), 3)

    def add_build5_schema(self):
        with closing(sqlite3.connect(self.root/'data/inventory.db')) as con,con:
            con.execute("ALTER TABLE components ADD COLUMN catalog_data TEXT NOT NULL DEFAULT '{}'")
            con.execute('CREATE TABLE intake_reviews(id TEXT PRIMARY KEY)')
            con.execute('CREATE TABLE merge_events(id TEXT PRIMARY KEY)')

    def test_reviewed_additive_migration_preserves_every_original_column_and_row(self):
        path=self.root/'data/inventory.db';before=ops.database_projection(path)
        self.add_build5_schema()
        result=ops.verify_database_preservation(before,path,5)
        self.assertTrue(result['original_fields_unchanged'])
        self.assertEqual(result['schema_additions']['columns'],{'components':['catalog_data']})
        self.assertEqual(result['schema_additions']['tables'],['intake_reviews','merge_events'])
        with self.assertRaises(ValueError):ops.verify_database_preservation(before,path,4)

    def test_additive_migration_cannot_hide_changed_stock_or_unknown_columns(self):
        path=self.root/'data/inventory.db';before=ops.database_projection(path)
        self.add_build5_schema()
        with closing(sqlite3.connect(path)) as con,con:con.execute('UPDATE components SET quantity=10')
        with self.assertRaises(ValueError):ops.verify_database_preservation(before,path,5)
        with closing(sqlite3.connect(path)) as con,con:
            con.execute('UPDATE components SET quantity=5');con.execute('ALTER TABLE components ADD COLUMN unexpected TEXT')
        with self.assertRaises(ValueError):ops.verify_database_preservation(before,path,5)

    def test_backup_verifies_saved_label_and_reference_photos(self):
        self.add_build5_schema()
        with closing(sqlite3.connect(self.root/'data/inventory.db')) as con,con:
            con.execute('UPDATE components SET catalog_data=?',(json.dumps({'photos':['/uploads/front.jpg','/uploads/retained.jpg']}),))
        self.assertEqual(ops.db_state(self.root/'data/inventory.db')['photo_references'],2)
        snapshot=self.snapshot();ops.verify(snapshot)
        (snapshot/'data/uploads/retained.jpg').unlink()
        with self.assertRaises(ValueError):ops.verify(snapshot)


if __name__ == '__main__':
    unittest.main()
