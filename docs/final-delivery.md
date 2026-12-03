# Final Delivery Record (v4.0-final)

Team "Top 2": Moe Thauk Ko (670503483) and Grittapob Chutitas (67070503402).
Final tagged commit: `d26fc8b` (tag `v4.0-final`, main). Deployed at https://inventory-ftuxc6vyna-as.a.run.app by the "Deploy demo" workflow, run 47100375034 (passed).
Automated results on `d26fc8b`: 24 test files, 89 tests, 0 failed. `npm run build` passes.

## 1. Requirement status

| Requirement | Feature / change | Contract | Tests | Red commit(s) | Green commit(s) | Issue / PR | Status |
|---|---|---|---|---|---|---|---|
| FR-13, FR-14 | F-15 Reject and cancel borrow requests | C-12 | STS-REQ-001..003 (API), STS-REQ-004 (UI) | 5aa9ec9, 917ccbd | 4b1f927, 5f31fbd | #55 / PR #58 | Implemented, covered, verified live |
| FR-12 | F-13 Inventory utilization report (Custodian only) | C-10 | STS-UTIL-001..003 (API), STS-UTIL-003 (UI) | d53d7dc, 5315519 | 9d68c46, 37e07b1 | #59 / PR #60 | Implemented, covered, verified live |
| NFR-04 | F-14 Common JSON error envelope, 404 handler, fail-fast startup validation | C-11 | STS-HARD-001 (API, UI), STS-HARD-002, STS-HARD-003 | 2c8f708, 89308c3, 9a085e3 | 369848d, 8af102a | #61 / PR #62 | Implemented, covered, verified live |
| BR-06 | CHG-02 Configurable maximum loan duration (`MAX_LOAN_DAYS`, default 14) | C-13 | STS-LOAN-001..004 | bc7de22 | f0a2ed6 | #63 / PR #65 (PR #64 closed automatically) | Implemented, covered, verified live |
| (test health) | Stale hardcoded checkout test dates replaced with relative dates | n/a | STS-CHECKOUT-001..003, Issue 36 test | n/a | 0bd1cae | #56 / PR #57 | Fixed |
| NFR-03 | Data survives a restart | n/a | none | n/a | n/a | n/a | See section 4 |

The red commit for F-15 API tests (5aa9ec9) did not reference its issue number in the commit message; it belongs to #55.

## 2. Contract C-13: configurable maximum loan duration (CHG-02, BR-06)

- **Setting:** environment variable `MAX_LOAN_DAYS`, a whole number of days from 1 to 999. Default when unset or empty: 14.
- **Checkout:** `POST /borrow-requests/:id/checkout` accepts `dueAt` between 1 day and `MAX_LOAN_DAYS` days after checkout. Outside that window: 400 in the common error envelope with the message "Due date must be between 1 and N days after checkout".
- **Default due date:** when `dueAt` is omitted, the due date is `MAX_LOAN_DAYS` days after checkout.
- **Startup:** an invalid `MAX_LOAN_DAYS` (0, negative, non-numeric, decimal) aborts startup with exit code 1 and a message naming the variable. The value is not printed.
- **Unchanged:** the 1-day minimum, the 409 rules and role checks.
- **Tests:** STS-LOAN-001 (cap 7, 8 days rejected, message names the limit), STS-LOAN-002 (cap 7, 7 days accepted), STS-LOAN-003 (unset: 14-day behaviour unchanged), STS-LOAN-004 (invalid values abort startup).

## 3. Live verification on the deployed build

Date: 2026-12-04. Site: https://inventory-ftuxc6vyna-as.a.run.app.

| Check | Result |
|---|---|
| Unknown route returns the common envelope (404, `NOT_FOUND`) | Pass (curl output saved) |
| Borrower cancels a pending request, status CANCELLED | Pass |
| Custodian rejects a pending request, status REJECTED, asset stays AVAILABLE | Pass |
| Custodian opens the Utilization report tab, totals and breakdowns shown | Pass |
| Failed request shows a clear server message (F-14) | Pass |
| Checkout due date beyond 14 days is rejected with a clear message (BR-06) | Pass |

## 4. Known limitations and disclosures

- **UI default due date** is hardcoded to 14 days. If a deployment sets a lower `MAX_LOAN_DAYS`, the server rejects the default with a clear 400 message. The UI does not read the setting.
- **Authentication secret:** sessions are opaque random tokens stored hashed in the database, so there is no signing secret to validate at startup. `JWT_SECRET` in `docker-compose.yml` is unused.
- **STS-HARD-003, STS-LOAN-002 and STS-LOAN-003** are regression guards over existing behaviour and CI configuration, so they passed when introduced. They are not red-first tests.
- **CI history:** the first CI run on the F-14 branch failed and the next run passed after a fix. PR #64 was closed automatically when its base branch merged; the same commits were merged through PR #65.
- **Merge fixes:** Ryugc resolved two small merge conflicts (duplicate `errorHandler` import in `app.ts`, a missing method delimiter in `inventoryService.ts`) before merging; the full suite passes on the merged result.
- **NFR-03 (restart survival):** Not measured in this delivery. Data is stored in PostgreSQL (configured and covered by the Dockerization tests), but no test or manual check of data surviving a restart was run, so this requirement is reported as configured, not verified..
- **Dependencies:** `npm audit` reports 7 vulnerabilities (1 moderate, 4 high, 2 critical). They were not addressed in this delivery.
