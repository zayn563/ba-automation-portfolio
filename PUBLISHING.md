# Publish this portfolio

**Project 02 update:** the portfolio repository already exists. Use [the CRM update guide](publishing/crm-pipeline-handoff-agent/GITHUB_WINDOWS_STEPS.md) to add a project through a branch and pull request. The original initial-publication instructions below describe Project 01's earlier packaging stage; do not repeat repository creation for the CRM update.

The intended public repository is **zayn563/ba-automation-portfolio**. The user has authorized preparing and publishing this completed project. This workspace has no GitHub authentication, so no remote repository, push, release or LinkedIn post has been performed here.

Follow these in order:

1. [Record the 75–90 second demonstration and four screenshots](publishing/RECORDING_AND_SCREENSHOTS.md).
2. [Run the complete Windows commands: install, authenticate, create, push, inspect CI and release](publishing/GITHUB_WINDOWS_STEPS.md).
3. [Use the ready-to-post LinkedIn copy](publishing/LinkedIn_Draft.md) after the repository is public.

The structure follows a root project index and one documented folder per weekly workflow. The project README covers the goal, tools, architecture, input/output example, setup, business rules, tests and limitations. The package also contains synthetic inputs, example workbooks, source references and a one-time empty storage seed.

Add the actual screenshots to the media folder; the supplied Prepare-Media.ps1 helper creates a gallery only from files present. Attach the recording as a GitHub release asset rather than storing a large video in Git history. MP4/MOV files are ignored by Git.

Use the newly extracted project folder for the initial commands. If the intended repository already exists, inspect it and use an update branch rather than replacing its history. No force-push is part of this process. No distribution license has been assigned automatically; public visibility alone does not grant an open-source license.

Projects 01 and 02 publish synthetic data only. Project 03 publishes summaries of public menu prices with their sources, not the full collected menus. Project 04 publishes results from the public Olist dataset, not the raw files. Used Data Table backups stay private. Keep unperformed manual edge checks disclosed in the acceptance record. No measured time-saving claim or hosted application is implied.

Keep the existing working v2.1 workflow. Publishing these files does not require another workflow import or a table reset.
