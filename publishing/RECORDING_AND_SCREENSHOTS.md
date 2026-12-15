# Record the project once and reuse the evidence

Target: one 75–90 second live demonstration, four screenshots, and an optional workflow image. Main LinkedIn asset: the video. GitHub asset: the screenshot gallery and video attached to the release. Use synthetic source files only.

## Prepare the initial result before recording

1. Start the existing n8n container and keep the published v2.1 workflow.
2. Open http://localhost:5678/form/sales-finance-investigation-v2.
3. Keep **Net invoice reconciliation (PKR)** selected.
4. Enter **Workspace = portfolio-demo**, **Period start = 2026-12-07**, **Period end = 2026-12-13**. If that workspace already has a rehearsal history, use a fresh name such as portfolio-demo-02 for the entire recording.
5. In **Sales reports**, choose Sales.xlsx from `01-sales-finance-reconciliation/test_files/01_equal_totals_hidden_errors`.
6. In **Finance reports**, choose Finance.xlsx from that same folder.
7. Submit once. Expect 1 match, 3 current exceptions and 3 saved open cases in a fresh workspace. Sales and Finance totals are both PKR 600.
8. Keep the result page open. Prepare `test_files/14_B_corrected` in File Explorer so its two files are easy to select later.
9. Download the baseline Excel now if you want to show it at the end. Do not upload that output workbook back into the workflow.

## Recording controls

On Windows 11 with the recording-capable Snipping Tool:

1. Click **Start**, type **Snipping Tool**, and open it.
2. Click **Record** (video icon), then **New**.
3. Select the browser content area, excluding the address bar and other tabs.
4. Turn on the microphone if you want narration. Click **Start**.
5. Follow the sequence below, then click **Stop**.
6. Locate the saved recording or use **Save as** if shown. Save a copy as `reconciliation-demo.mp4` outside the extracted repository.

If Snipping Tool has no Record option, use an existing screen recorder; there is no need to install a new editing suite for this project. Keep text readable, trim file-picker waits, and preserve the true sequence. A 1080p landscape recording is suitable if available. Do not replace live screens with generated mockups.

## 75–90 second sequence

| Time | Exact navigation/action | Short narration |
|---|---|---|
| 0–12s | Initial result: show the headline, the 1/3 counts and amount bridge/totals | “Both reports total PKR 600, but three invoice discrepancies are hidden behind those totals.” |
| 12–25s | Click **Continue to latest investigations** or **Open latest investigations**. In invoice B's row, click **Open case**. Show original Sales 200 and Finance 250. | “The workflow compares invoices and keeps the file and row evidence for investigation.” |
| 25–43s | Click **Review / update this case**. Leave identity/version fields unchanged. Owner: Demo Sales owner; Status: Correction requested; Reviewer: Zain; Explanation: Sales should be 250. Correct the source report and recheck.; Evidence reference: Synthetic invoice B. Leave Corrected invoice ID blank. Click **Save update and continue**. | “An analyst records an owner and correction request. The confirmation shows what was saved, without opening another tab.” |
| 43–63s | Click **Recheck corrected reports**. Keep the same workspace, dates and profile. Replace the uploads with the full Sales.xlsx and Finance.xlsx pair from **14_B_corrected**. Submit once. | “After correcting the source, I upload the full current report pair for a fresh check.” |
| 63–80s | Open latest investigations, then invoice B. Show **Resolved by recheck**, original 200/250, latest 250/250 and the history. | “B now resolves. C and D stay open. The original finding and the correction history remain available.” |
| 80–90s | Briefly show the Excel reconciliation or the saved-case overview | “The output is available in Excel and CSV. The repository includes the workflow, synthetic data and tests.” |

Expected after folder 14: 2 matches, 2 current exceptions; 1 saved resolved case and 2 still open. Sales total 650 and Finance 600: the changed total is correct. Do not force the totals to agree.

Optional ending instead of Excel: recheck the full pair from **20_all_cases_corrected** in the same workspace. Expect 4 matches, 0 exceptions and all 3 saved cases resolved. Keep this out of the main recording if it makes the video too long.

## Four screenshots to capture during the same sequence

Use **Win + Shift + S**, select the useful area, open the capture and save it as a PNG. Crop the address bar and unrelated applications. Save into `01-sales-finance-reconciliation/media` in the extracted package.

| Filename | Where to navigate | Include in the crop |
|---|---|---|
| 01-initial-discrepancies.png | Initial result from folder 01 | Headline and 1 match / 3 exceptions. If the bridge is below the fold, capture a second area only if necessary; never shrink text to fit everything. |
| 02-correction-request.png | Invoice B immediately after saving the review | Invoice B, Correction requested, Demo Sales owner and last saved action. Show the saved result, rather than an unsubmitted form. |
| 03-recheck-history.png | Invoice B after folder 14 recheck | Resolved by recheck, original 200/250, latest 250/250 and case history. Two images are fine if a single readable crop cannot fit these. |
| 04-excel-output.png | Download Excel and open Reconciliation Summary | Readable result and counts, with workbook sheet tabs visible. Use the folder-14 output or clearly identify a different demonstrated run. |

Optional: `05-workflow-overview.png`. Open the n8n editor; collapse side panels and zoom until the three grouped sections are readable. The canvas is useful implementation evidence, but the user-facing outcome is the main story.

Do not use the densely packed raw Data Table CSV as a promotional screenshot. Keep it as a private backup. Case/history CSV screenshots can be supplementary evidence after column widths are adjusted.

## Add the media to the repository

After saving the four PNGs, open PowerShell in the extracted portfolio root and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\publishing\Prepare-Media.ps1
```

This builds `media/README.md` using the images actually present and refreshes the package manifest. It does not publish, open a browser or change n8n. `ExecutionPolicy Bypass` applies only to this child PowerShell process; inspect the supplied script if desired. That Windows helper has been inspected here but not executed in a native Windows session.

Open the generated gallery after pushing. The root project README links to it. MP4 files are intentionally ignored by Git; attach the video to a GitHub release and upload it natively to LinkedIn.

## Publishing order

1. Capture the four screenshots and video.
2. Prepare the gallery.
3. Follow [the Windows GitHub commands](GITHUB_WINDOWS_STEPS.md).
4. Confirm the repository displays correctly and its actual Actions result.
5. Upload the video and paste the text from [LinkedIn_Draft.md](LinkedIn_Draft.md).

Official instructions: [Microsoft Snipping Tool](https://support.microsoft.com/en-au/windows/apps/use-snipping-tool-to-capture-screenshots) and [LinkedIn video upload](https://www.linkedin.com/help/linkedin/answer/a7494039).
