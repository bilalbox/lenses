# Lenses implementation plans

Prepared 2026-12-15 at `5353715`. Read each plan before editing. Update its status after verification.

| Plan                                                                | Priority | Effort | Requires | Status |
| ------------------------------------------------------------------- | -------- | ------ | -------- | ------ |
| [001 Report verified offline coverage](001-offline.md)              | P1       | S      | —        | DONE   |
| [002 Validate verse destinations before saving](002-verse.md)       | P1       | M      | —        | DONE   |
| [003 Retry transient translation failures](003-translation.md)      | P1       | S      | —        | DONE   |
| [004 Prefer settled layer data on return navigation](004-layers.md) | P1       | S      | —        | DONE   |
| [005 Recover partial quiz loads](005-quiz.md)                       | P1       | M      | 004      | DONE   |
| [006 Use the active Balagha mode for progress](006-qarinah.md)      | P2       | S      | —        | DONE   |
| [007 Separate public and complete dataset rebuilds](007-rebuild.md) | P2       | S      | —        | DONE   |

## Dependencies

Land 004 before 005 so quiz retries can rely on settled layer state. Other plans are independent. Coordinate shared locale edits in 001, 002 and 005.

## Considered and rejected

Skipping bulk downloads under Data Saver is intentional. Keep the experimental lens toggles. Product proposals are outside this batch.
