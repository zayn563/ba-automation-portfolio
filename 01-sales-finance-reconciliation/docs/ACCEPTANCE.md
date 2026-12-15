# Live acceptance record

Status reflects only available evidence. Do not mark a test passed without observing it on the local n8n installation. The supplied sample states are synthetic packaging outputs, not backups of the user's live log.

| ID | Check | Current evidence | Action / expected result |
|---|---|---|---|
| L01 | Table initialized in Personal | Screenshot observed | One root row, exact table name, five String columns |
| L02 | Baseline 01 | Screenshot observed | 1 matched; 3 open; totals 600/600 |
| L03 | Corrected pair 14 | Screenshot observed | 2 matched; 2 open; 1 resolved; totals 650/600 |
| L04 | Detailed B history | System timeline and original/corrected evidence observed in screenshots | Manual owner/reviewer timeline still needs its own confirmation | 
| L05 | Reopen saved log without upload | Observed in screenshots | Saved cases available through GET link | 
| L06 | Restart existing container | Pending | Same history after restart; retain data volume |
| L07 | Baseline → 14 → 19 | Returned-discrepancy counts and exported history observed in RUN-76 | 1 matched, 3 comparison exceptions, 3 open / 0 resolved; latest history screenshot shows B reopening with Discrepancy returned |
| L08 | Baseline → 20 → 27 | Observed in screenshots: RUN-77 then RUN-80 | RUN-77: 4 matched, 0 open / 3 resolved. RUN-80: 1 current match, 0 current exceptions, but 3 saved cases reopened as absent |
| L09 | Two review forms at one version | Pending | Second submission rejected as stale |
| L10 | Invalid/ambiguous recheck 17/18 | Pending | B cannot resolve from unreliable data |
| L11 | Explain B → 21 → 22 | Pending | Explanation retained while unchanged; evidence change reopens |
| L12 | Different workspace/week | Pending | Earlier scope does not change |
| L13 | Excel and case/history CSV downloads | Excel download opened; expected 4/0 summary counts observed | Header-only current investigation CSV is expected for RUN-80. Latest screenshots show saved B/C/D open rows and review/recheck events. Complete CSV bytes and raw backup integrity are not verified from screenshots |

Record the result, date, relevant run reference and any failure notes below. Keep signed form URLs and real data out of public evidence.

## Release gates

- [ ] L04–L13 completed, or any unexecuted case clearly disclosed in the public release note.
- [ ] Export a backup of the used Data Table; keep it outside the public repository.
- [ ] Record the demonstration using synthetic data.
- [ ] Add the real repository URL to the LinkedIn draft.
- [ ] Confirm the chosen repository visibility and distribution license.
- [ ] Publish only claims supported by the demonstrated behavior and test reports.

## v2.1 navigation acceptance

- [x] User confirms the new navigation no longer opens additional tabs.
- [x] Overview → case → review → saved confirmation works in that tab, reported by user.
- [x] Last saved action identifies invoice C, reviewer zayn, Correction requested, and its saved timestamp; owner Demo Finance owner retained.
- [x] RUN-76/77/80 screenshots clearly label comparison snapshots; current overview is available separately.
- [ ] Source-run evidence returns to the selected invoice in the same tab.

C owner assignment and reviewer follow-up are observed in v2/v2.1 screenshots. Core native v2.1 navigation is confirmed by the user. Restart persistence, raw backup integrity and the remaining unperformed edge checks are not yet confirmed.

## Export interpretation

The investigation_list.csv download contains current-comparison exceptions only. In RUN-80, the only current invoice matches, so that CSV correctly contains headers only. The three unresolved historical cases belong to the saved log; use Saved cases CSV or All case history CSV for those.

The Data Table backup screenshot shows a long JSON payload in Excel. A screenshot does not establish a valid backup. Keep the original downloaded CSV unchanged, avoid resaving through Excel, and validate its complete payload before using it for restoration. No backup restore has been performed.

## Latest supplied CSV evidence

The user supplied Excel views of saved cases and all case history. These show B/C/D Open after RUN-80, retained original/latest amounts, C's reviewer and owner, and returned/matched/absent events across RUN-76/77/80. This establishes readable exports and additional history evidence. It does not establish a complete raw Data Table backup or a restore. The user reports the current workflow is working fine and requests publication.
