# Form 6 — Manual Testing Guide

Comprehensive checklist for testing the full Form 6 lifecycle (submit → approve / reject → resubmit).

---

## Form Types

| Form | Content | Data Entry |
|------|---------|------------|
| **6A** | Teaching Staff (Pre-Primary to Class 10) | Verify faculty profiles |
| **6B** | Non-Teaching Staff | Add/edit/delete staff records |
| **6C Lower** | Student Strength (Pre-Primary to Class 10) | Enter boys/girls/sections per class |
| **6C Higher** | Student Strength (Class 11 & 12) | Enter boys/girls/sections per stream |
| **6D** | Teaching Staff (Class 11 & 12) | Verify faculty profiles |

## Statuses

```
NOT_SUBMITTED → (submit) → SUBMITTED → (approve) → APPROVED ✅
                                      → (reject)  → REJECTED → (resubmit) → SUBMITTED → ...
```

---

## 1. Happy Path — Submit & Approve

### Headmaster (Mobile App)

- [ ] Open Form 6 menu → all forms show **"Not Submitted"** status
- [ ] Open Form 6A → faculty list is displayed
- [ ] Expand a faculty card → qualification, experience, teaching classes visible
- [ ] Verify/Reject individual faculty members via action buttons
- [ ] Check the confirmation checkbox at the bottom
- [ ] Tap **"Submit Form 6A"** → success alert → status changes to **"Submitted"**
- [ ] Verify the form inputs are now **read-only** (cannot edit after submission)
- [ ] Go back to Form 6 menu → 6A card shows **"Submitted"** with pending icon

### Admin (CMS)

- [ ] Go to **Form 6 → Submissions** tab
- [ ] Verify the submitted form appears in the table with status **"SUBMITTED"**
- [ ] Click the row to expand/view the form data
- [ ] Click **Approve** (✓ button) → status changes to **"APPROVED"**
- [ ] Verify the Approve/Reject buttons **disappear** after approval

### Headmaster (Post-Approval)

- [ ] Open the form again → banner shows **"Your Form 6A submission has been approved"**
- [ ] Verify the form is fully **read-only** — no submit button, no checkbox
- [ ] Go to Form 6 menu → 6A card shows **"Approved"** with green checkmark

> **Repeat** the above for all 5 form types (6A, 6B, 6C Lower, 6C Higher, 6D).

---

## 2. Reject & Resubmit Flow

### Admin — Reject

- [ ] From the Submissions table, find a **SUBMITTED** form
- [ ] Click **Reject** (✗ button) → rejection dialog opens
- [ ] Enter a rejection reason (e.g., _"Class 8 data seems incorrect"_)
- [ ] Submit → status changes to **"REJECTED"**
- [ ] Verify the Approve/Reject buttons **disappear** after rejection

### Headmaster — See Rejection

- [ ] Open the rejected form → **red banner** shows _"Your Form 6X Submission was rejected"_
- [ ] Verify the **rejection reason** is displayed below the banner
- [ ] For 6C Lower / 6C Higher: verify inputs are **editable** again
- [ ] For 6A / 6D: verify faculty cards can be re-verified
- [ ] For 6B: verify staff can be added/edited/deleted

### Headmaster — Resubmit

- [ ] Make corrections to the data (or leave unchanged)
- [ ] For **6C Lower / 6C Higher**: tap **"Resubmit Form 6C"** directly (no checkbox needed)
- [ ] For **6A / 6D**: check the confirmation checkbox → tap **"Resubmit Form 6A/6D"**
- [ ] For **6B**: tap **"Resubmit Form 6B"** → confirmation dialog → Submit
- [ ] Verify success alert says _"resubmitted"_ (not "submitted")
- [ ] Verify status changes back to **"Submitted"** / pending approval
- [ ] Verify the rejection reason is **cleared**

### Admin — Re-Approve After Resubmit

- [ ] Verify the resubmitted form appears as **"SUBMITTED"** again in the table
- [ ] Approve/Reject buttons should be visible again
- [ ] Approve the form → status changes to **"APPROVED"**

---

## 3. Missing Forms Tab (Admin CMS)

- [ ] Go to **Form 6 → Missing Forms** tab
- [ ] Schools with all forms NOT_SUBMITTED, DRAFT, or REJECTED should appear as **missing**
- [ ] Only **SUBMITTED** and **APPROVED** forms count as "submitted"
- [ ] Verify the count badge matches the actual number of missing schools

### After Rejection

- [ ] Reject a previously approved form's school
- [ ] Verify the school now appears in the **Missing Forms** list
- [ ] After resubmit + approval, verify the school **disappears** from Missing Forms

---

## 4. Edge Cases

### 4.1 Empty Form Submission

- [ ] **6B**: Try submitting with 0 non-teaching staff → should show error alert
- [ ] **6C Lower/Higher**: Submit with all zeros → should succeed (valid data)
- [ ] **6A/6D**: Submit when no faculty exist → verify behavior (empty list)

### 4.2 Rejection Without Reason

- [ ] Admin tries to reject with an empty reason → should show validation error
- [ ] Admin tries to reject with whitespace-only reason → should show validation error

### 4.3 Double Submit Prevention

- [ ] Tap Submit button rapidly → only one request should go through
- [ ] Verify the button is **disabled** while the mutation is pending (spinner shown)

### 4.4 Rejecting an Already-Approved Form

- [ ] Try rejecting an APPROVED form via API → should return **400 Bad Request** ("Only submitted forms can be rejected")
- [ ] Verify the admin CMS **hides** Approve/Reject buttons for APPROVED forms

### 4.5 Rejecting an Already-Rejected Form

- [ ] Try rejecting a REJECTED form via API → should return **400 Bad Request**
- [ ] Verify the admin CMS **hides** Approve/Reject buttons for REJECTED forms

### 4.6 Resubmitting a Non-Rejected Form

- [ ] Try calling the resubmit API on a SUBMITTED form → should return **400 Bad Request** ("Only rejected forms can be resubmitted")
- [ ] Try calling the resubmit API on an APPROVED form → should return **400 Bad Request**

### 4.7 Resubmit by a Different User

- [ ] Try resubmitting from a different headmaster's account → should return **403 Forbidden** ("You can only resubmit your own forms")

### 4.8 Editing Data After Submission

- [ ] **6B**: Try adding/deleting non-teaching staff after SUBMITTED → should be blocked
- [ ] **6C**: Verify input fields are **disabled** after SUBMITTED
- [ ] **6A/6D**: Verify Verify/Reject buttons are hidden after form submission

### 4.9 Editing Data After Rejection (Should Be Allowed)

- [ ] **6B**: Add/edit/delete non-teaching staff after REJECTED → should work
- [ ] **6C**: Edit student strength numbers after REJECTED → should work
- [ ] **6A/6D**: Re-verify faculty after REJECTED → should work

### 4.10 Notification Delivery

- [ ] After admin **rejects** → headmaster should receive a push notification with the reason
- [ ] Check notification text: _"Your 6A form needs changes. Reason: ..."_

### 4.11 Pull-to-Refresh

- [ ] After admin approves/rejects, pull-to-refresh on the mobile form → status updates correctly
- [ ] Navigate away and back to the form → status is up-to-date

### 4.12 Multiple Reject-Resubmit Cycles

- [ ] Submit → Reject → Resubmit → Reject → Resubmit → Approve
- [ ] Verify each cycle works cleanly — no stale rejection reasons, status resets correctly

---

## 5. Cross-Form Checks

- [ ] Submit only Form 6A → Missing Forms shows the school as missing (4 forms still missing)
- [ ] Submit all 5 forms → school **disappears** from Missing Forms completely
- [ ] Reject one form out of 5 → school **reappears** in Missing Forms
- [ ] Filter by "All Submitted" → shows only schools with all 5 forms approved/submitted
- [ ] Search for a school → results match across all tabs (Submissions + Missing)

---

## 6. Quick Reference — API Endpoints

| Action | Method | Endpoint |
|--------|--------|----------|
| Submit 6A | POST | `/form-6/submit-6a` |
| Submit 6B | POST | `/form-6/submit-6b` |
| Submit 6C Lower | POST | `/form-6/submit-6c-lower` |
| Submit 6C Higher | POST | `/form-6/submit-6c-higher` |
| Submit 6D | POST | `/form-6/submit-6d` |
| Approve | POST | `/form-submissions/:id/approve` |
| Reject | POST | `/form-submissions/:id/reject` |
| Resubmit | POST | `/form-submissions/:id/resubmit` |
