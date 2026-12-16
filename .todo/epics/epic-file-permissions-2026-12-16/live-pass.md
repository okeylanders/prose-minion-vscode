# Extension Development Host · C · File permissions

Okey, on macOS with a disposable *Alice* workspace. Record the build, result and any failure beside each step.

- [ ] Ask a persona to create a note in a new folder and press Create. `ls -l` shows the file `-rw-r--r--` and the folder `drwxr-xr-x` (with the default umask 022).
- [ ] Run an Assistant tool on a chapter; the saved report under `prose-minion/reports/files/…` is `-rw-r--r--`.
- [ ] Nothing is left in a stage or recovery folder afterwards.
- [ ] macOS: Create a note in a new folder → `ls -l` shows `-rw-r--r--`, `ls -ld` shows `drwxr-xr-x` (default umask).
- [ ] macOS: save a report → `prose-minion/reports/files/*` is `-rw-r--r--`, with no `.stage-*` or `.pm-create-*` left behind.
