# Add Project 02 to the existing portfolio — Windows PowerShell

Repository: **zayn563/ba-automation-portfolio**. This update adds a project folder to the existing repository; no new GitHub repository is needed.

Run one numbered block at a time. If a command fails, stop and read its output before continuing. The ZIP provides both a readable `portfolio-update/` folder and a Git patch. **Use the patch route below**; you do not need to copy files one by one.

## 1. Extract and inspect the download

Extract **CRM_Project_02_Portfolio_Update.zip** in File Explorer. The extracted directory contains:

- START_HERE.md — short navigation and current status.
- Project_02_Update.patch — the complete repository update, including binary sample files.
- portfolio-update/ — readable copies of all changed/new repository files.
- BUILD_REPORT.json — package/test verification results.

Do not upload the ZIP itself as a substitute for the project files, and do not copy an additional surrounding folder into the repository.

## 2. Test the separate n8n import first

Import `portfolio-update/02-crm-pipeline-handoff-agent/workflows/CRM_Pipeline_Handoff_Agent.json` as a separate workflow. Follow its `docs/SETUP.md` to reconnect two credentials and select two fresh tracking tables. Keep the original workflow and its history intact.

Run the whole workflow manually and compare the downloaded reports. Then repeat unchanged. The fresh tables create a new baseline; they do not inherit the original clearances from run 148. Mark native acceptance only after observing it. You can package/publish the project with acceptance explicitly pending, but must not claim that import was verified.

The workflow is manual, so the n8n Publish button is not needed. A GitHub push does not host a public n8n application.

## 3. Check Git and GitHub CLI

Open Windows PowerShell and run:

```powershell
git --version
gh --version
```

If one is missing, run only its installation command:

```powershell
winget install --id Git.Git -e --source winget
winget install --id GitHub.cli -e --source winget
```

Close and reopen PowerShell after installation, then recheck. Alternatives: https://git-scm.com/download/win and https://cli.github.com/.

## 4. Authenticate as zayn563

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes workflow
gh auth setup-git
gh api user --jq .login
```

Follow the terminal/browser device-login prompts. Expected final account: `zayn563`. The workflow scope permits adding the included GitHub Actions file. Credentials are handled locally; do not paste a token into chat.

## 5. Clone the existing repository into a fresh working folder

```powershell
Set-Location ([Environment]::GetFolderPath('MyDocuments'))
git clone --config core.autocrlf=false https://github.com/zayn563/ba-automation-portfolio.git ba-automation-portfolio-crm
Set-Location .\ba-automation-portfolio-crm
git switch -c add-crm-pipeline-agent
git status --short
```

Expected: a new review branch and no changes listed. The clone config preserves the LF file bytes used by the inventory. This affects this clone rather than a global Git setting.

If that local directory already exists, inspect it or choose another new directory name; do not delete it or clone over existing work. No `git init`, repository creation or force-push is required.

## 6. Apply the provided update

Copy the full path to the **extracted download directory** in File Explorer. It is the directory directly containing Project_02_Update.patch. Then run:

```powershell
$packageFolder = Read-Host 'Paste the extracted package folder path without surrounding quotes'
$patchPath = Join-Path $packageFolder 'Project_02_Update.patch'
Test-Path -LiteralPath $patchPath
git apply --check "$patchPath"
```

Test-Path must print True. `git apply --check` must finish without an error. If it fails, stop: the current repository may differ from the inspected base. Do not force the patch or overwrite shared files to bypass a conflict.

After that successful check:

```powershell
git apply "$patchPath"
git status --short
git diff --stat
git diff -- README.md .gitignore PUBLISHING.md FEATURE_HIERARCHY.md
```

Expected: the new Project 02 directory, its CI and publishing files, and reviewed changes to the portfolio index, ignore rules, publishing guidance, roadmap and file inventory. Existing `01-sales-finance-reconciliation/` files and its CI file should not change.

If native acceptance was completed, update `02-crm-pipeline-handoff-agent/docs/ACCEPTANCE.md` with actual execution IDs and outcomes before committing. With Node installed, refresh the inventory after any edit:

```powershell
node .\publishing\refresh-portfolio-manifest.mjs
```

If you have not changed any package files, its inventory is already prepared.

## 7. Optional local tests

The package's 104 offline checks passed locally. To run them yourself, Node.js 22+ and Python 3 are needed; no npm install or pip install is required. GitHub Actions installs its own runtimes, so this local step is optional.

```powershell
node --version
python --version
Push-Location .\02-crm-pipeline-handoff-agent
npm test
Pop-Location
node .\publishing\refresh-portfolio-manifest.mjs --check
```

If Node or Python is not installed, skip local execution and inspect the actual CRM check on the pull request. Do not describe an unrun local suite as having run on your machine.

## 8. Check commit identity

```powershell
git config user.name
git config user.email
```

If either is missing or incorrect, set this clone's identity:

```powershell
$authorName = Read-Host 'Your Git commit author name'
$authorEmail = Read-Host 'Your verified GitHub email or exact GitHub noreply address'
git config user.name "$authorName"
git config user.email "$authorEmail"
```

Find your exact noreply address in GitHub Settings > Emails if you use email privacy.

## 9. Stage, inspect and commit

```powershell
git add -- 02-crm-pipeline-handoff-agent publishing/crm-pipeline-handoff-agent publishing/refresh-portfolio-manifest.mjs .github/workflows/crm-checks.yml README.md .gitignore PUBLISHING.md FEATURE_HIERARCHY.md PORTFOLIO_MANIFEST.json
git diff --cached --stat
git diff --cached --check
git status --short
```

Confirm the staged files match the intended update and no raw credentials/database are included. Then:

```powershell
git commit -m "Add Project 02 CRM pipeline and handoff investigation"
git push -u origin add-crm-pipeline-agent
```

## 10. Open the pull request and inspect checks

```powershell
gh pr create --repo zayn563/ba-automation-portfolio --base main --head add-crm-pipeline-agent --title "Add Project 02: CRM pipeline and handoff investigation" --body-file .\publishing\crm-pipeline-handoff-agent\PR_BODY.md
gh pr view --web
gh pr checks --watch
```

The **CRM checks / crm-offline** job must appear and pass. If no check appears immediately, refresh and rerun the check command. An absent check is not a pass. Project 01's Reconciliation checks can be skipped because its path filter is specific to that project. A green Project 01 job alone is not CRM evidence.

## 11. Merge after review

Once the CRM checks pass and the PR file list is correct:

```powershell
gh pr merge --merge --delete-branch
gh repo view zayn563/ba-automation-portfolio --web
```

Confirm that the root README links Project 02, Project 01 still opens, and the new workflow/code/prompts/examples exist. Download the raw HTML and Excel files to read them. Repository publication is not a hosted CRM service.

## 12. Video, release and LinkedIn

Use the included DEMO_SCRIPT.md to record about 90 seconds. Add real screenshots to media/ and refresh the inventory after changing files. The existing repository ignores MP4/MOV files; attach the video to a project-specific release instead of Git history.

Optional commands once the recording exists and the reviewed update is on main:

```powershell
gh release create crm-v1.0 --repo zayn563/ba-automation-portfolio --target main --title "Project 02 - CRM Pipeline and Handoff Investigation v1.0" --notes-file .\publishing\crm-pipeline-handoff-agent\Release_Notes.md --latest=false
$demoVideo = Read-Host 'Paste the full video path without surrounding quotes'
gh release upload crm-v1.0 "$demoVideo" --repo zayn563/ba-automation-portfolio
```

This leaves Project 01's release intact and does not designate the new release as the global latest. If the tag already exists, inspect it rather than recreating/overwriting it. Review LinkedIn_Draft.md against the real import/CI/video status, then publish it manually with the actual demonstration.

## Official references

- https://cli.github.com/manual/gh_auth_login
- https://cli.github.com/manual/gh_pr_create
- https://cli.github.com/manual/gh_pr_checks
- https://cli.github.com/manual/gh_pr_merge
- https://cli.github.com/manual/gh_release_create
- https://docs.n8n.io/workflows/export-import/
- https://docs.n8n.io/workflows/publish/
