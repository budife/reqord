# REQORD local browser checklist

Use an isolated browser profile with test data at http://127.0.0.1:5501/index.html.

1. Open the main page with external network access disabled. Check that no login is needed and all application resources come from the local origin.
2. Add a work order, edit the team, note and deadline, then reload. Verify the saved values and activity history.
3. Open Kanban, Board and Summary in other tabs. Drag one Kanban card and verify the other tabs update. Confirm that unrelated Waiting Brief and 1st Draft cards retain their status.
4. Change priority in bulk, undo a single deletion and restore a backup in Settings.
5. Export JSON and XLSX. Cancel a replacement import, then confirm it with a trusted test workbook. Restore the JSON and compare items and activity history.
6. Open login.html and verify it redirects locally. Check that the read-only Board offers no edit controls.
7. Start with a Preview item older than three days. Reopen the main page and check it moves to Done only once.
