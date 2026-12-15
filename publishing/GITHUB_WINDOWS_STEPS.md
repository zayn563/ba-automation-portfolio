# Publish the weekly portfolio from Windows PowerShell

Target repository: **zayn563/ba-automation-portfolio**, **Public**. These instructions publish the prepared local project; they do not deploy a public n8n server. This workspace has no authenticated GitHub session, so no remote repository, push or post has been performed here.

Run the numbered sections in order. Run commands one block at a time. If a command fails, stop and inspect the message before running the next block. Do not force-push or replace an existing repository.

## 1. Extract the prepared package

1. Download the latest **BA_Automation_Portfolio_GitHub_Package.zip** from this chat.
2. In File Explorer, right-click it, choose **Extract All**, choose a location and click **Extract**.
3. Open the inner folder **ba-automation-portfolio**. Its top level contains README.md, PUBLISHING.md, .github and 01-sales-finance-reconciliation. This is the Git root, not the parent Downloads folder or the project subfolder.
4. Record the demo and copy the named screenshots to **01-sales-finance-reconciliation/media**.
5. In that portfolio root, click the File Explorer address bar, type **powershell**, then press **Enter**.
6. Run:

```powershell
Get-Location
Get-ChildItem -Force
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\publishing\Prepare-Media.ps1
```

Expected: the inner portfolio directory is the current location; the gallery reports four screenshots (five if the optional overview is included). A count of zero means you have not yet copied the correctly named PNGs.

## 2. Check/install Git and GitHub CLI

```powershell
git --version
gh --version
```

Only install the tool that is missing:

```powershell
winget install --id Git.Git -e --source winget
winget install --id GitHub.cli -e --source winget
```

Accept installer prompts. Close the entire terminal window, then open a new PowerShell window from the portfolio folder using the same address-bar method. Check the versions again. If winget is missing, use [Git for Windows](https://git-scm.com/download/win) and [GitHub CLI installation](https://github.com/cli/cli/blob/trunk/docs/install_windows.md).

## 3. Sign in to the correct GitHub account

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes workflow
```

Follow the terminal instructions to copy the one-time code and open the browser. Enter it at GitHub's device-login page, sign in as **zayn563**, and authorize GitHub CLI. The workflow scope is used to publish the included `.github/workflows` file. If asked whether to authenticate Git with GitHub credentials, answer Yes.

Then run:

```powershell
gh auth status
gh api user --jq .login
gh auth setup-git
```

Expected login: **zayn563**. If another account appears, stop and switch/sign in to zayn563 before creating a repository. Never paste a GitHub token into chat.

## 4. Initialize this local repository and set commit identity

This block is for the newly extracted folder, which has no Git history.

```powershell
git init -b main
git config user.name "Zain"
$commitEmail = Read-Host "Paste your verified GitHub email or your exact GitHub noreply address"
git config user.email "$commitEmail"
git config --get user.name
git config --get user.email
```

To find the noreply address: GitHub profile picture → **Settings** → **Emails** → look for the GitHub-provided address under **Keep my email addresses private**. Copy it exactly. The configuration above applies only to this repository. You may use your preferred public author name instead of Zain.

## 5. Stage and commit the prepared project

```powershell
git add .
git diff --cached --stat
git status --short
```

Expect the workflow, documentation, source, tests, synthetic XLSX files and screenshots. Do not add real business invoices or the used Data Table backup. The supplied `.gitignore` omits private-data, local-backups and videos. Then:

```powershell
git commit -m "Add Sales-Finance reconciliation and investigation workflow"
```

## 6. Create the public GitHub repository and push

This command performs both the repository creation and initial push:

```powershell
gh repo create zayn563/ba-automation-portfolio --public --source=. --remote=origin --push --description "Weekly business analysis automation portfolio: workflows, sample data, tests and case studies."
```

If GitHub reports that the repository already exists, stop; inspect it before choosing an existing-repository update route. Do not rerun init in another folder, delete a repository or force-push to bypass that message.

After successful creation:

```powershell
gh repo edit zayn563/ba-automation-portfolio --add-topic n8n --add-topic business-analysis --add-topic workflow-automation --add-topic reconciliation
gh repo view zayn563/ba-automation-portfolio --web
```

The browser should show the Public repository and rendered root README. Open **01-sales-finance-reconciliation**, read its README and click **Live demonstration gallery**. Verify that the four screenshots display.

## 7. Check actual GitHub Actions

On the repository, click **Actions** → **Reconciliation checks** → the newest run. Wait for the result. A green run establishes that the portable tests executed on GitHub; it does not establish desktop Excel or live n8n browser behavior.

Equivalent terminal commands:

```powershell
gh run list --workflow reconciliation-checks.yml --limit 5
gh run watch --exit-status
```

Choose the matching latest run if prompted. If the list is empty immediately after pushing, refresh Actions and check that Actions is enabled. If a run fails, inspect the failed step before posting a claim that CI passed.

## 8. Publish a named project release and attach the recording

Only after checking the push and CI result:

```powershell
gh release create reconciliation-v2.1 --target main --title "Project 01 - Sales-Finance Reconciliation v2.1" --notes-file .\publishing\Release_Notes.md
$demoVideo = Read-Host "Paste the full path to reconciliation-demo.mp4 (without surrounding quotes)"
gh release upload reconciliation-v2.1 "$demoVideo"
gh release view reconciliation-v2.1 --web
```

Expected: release notes and a downloadable video asset. The release also provides GitHub-generated source archives. The tag identifies this project version; future weekly projects stay in the same repository under new folders.

## 9. Publish on LinkedIn

1. Open your LinkedIn homepage while signed in to your intended profile.
2. Click the **Video** icon in the share box (or **Start a post**, then the media/video option).
3. Choose **Upload from computer**, select `reconciliation-demo.mp4`, and wait for processing.
4. Select a readable thumbnail if offered. Add/review captions if you used narration.
5. Click **Next**. Paste the post body from LinkedIn_Draft.md. Confirm the repository URL now opens publicly.
6. Use the dropdown next to your name to choose the audience. Select **Anyone** if you want a public portfolio announcement, and allow comments if you want discussion.
7. Review the preview, then click **Post**.
8. Open the posted item, choose **…** → **Copy link to post** if available. Save that URL below the demo section of the project README when updating the portfolio.

Use the video as the main announcement and screenshots in the repository. Ask one specific closing question. No posting time, hashtag count or question guarantees visibility.

## 10. Later updates / next weekly project

From the existing repository, after adding reviewed files or the next project folder:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\publishing\Prepare-Media.ps1
git add .
git diff --cached --stat
git commit -m "Update portfolio evidence and project documentation"
git push
```

Do not run `gh repo create` again. Future folders can be 02-digital-invoice-capture and 03-messy-report-normalization. Add a new row in the root README's project table for each completed project.

## Official command references

- [Install Git on Windows](https://git-scm.com/download/win)
- [Install GitHub CLI on Windows](https://github.com/cli/cli/blob/trunk/docs/install_windows.md)
- [Browser authentication](https://cli.github.com/manual/gh_auth_login)
- [Configure Git authentication](https://cli.github.com/manual/gh_auth_setup-git)
- [Create and push a repository](https://cli.github.com/manual/gh_repo_create)
- [Create a release](https://cli.github.com/manual/gh_release_create)
- [Upload a video to LinkedIn](https://www.linkedin.com/help/linkedin/answer/a7494039)
