# Lendlog Security Specification

## 1. Data Invariants
1. **Owner-Isolated Profiles**: `/users/{userId}` and `/users/{userId}/workspaces/{workspaceId}` can only be read or written by the authenticated user matching `userId`.
2. **Master Gate Membership**: Every read or write on `/workspaces/{workspaceId}/items/*` and `/workspaces/{workspaceId}/loans/*` requires the caller to exist in `/workspaces/{workspaceId}/members/{request.auth.uid}`.
3. **No Enumerable Invites**: `/workspaceInvites/{inviteCode}` strictly denies `list` queries so invite codes cannot be scraped. Only exact `get` lookups are permitted to verified signed-in users.
4. **No Self-Assigned Ownership**: Joining a workspace via `/workspaceInvites/{inviteCode}` can only assign `role: 'member'`, never `'owner'`.
5. **Relational Existence**: A loan record can only be created when its referenced `itemId` exists in the same workspace.
6. **Immutable Metadata**: `ownerId`, `createdBy`, `createdAt`, `userId`, and `joinedAt` cannot be altered after creation.
7. **Terminal State Locking**: Once a loan reaches `'returned'` or `'cancelled'`, no subsequent client updates are allowed.
8. **Strict Server Timestamps**: `createdAt`, `updatedAt`, and `joinedAt` must equal `request.time`.
9. **Inventory Quantity Bounds**: `quantityTotal` is an integer in `[1, 9999]`, and `quantityAvailable` is an integer in `[0, quantityTotal]`.
10. **PII Isolation**: No email addresses or phone numbers are stored in shared `/members` documents; user preferences live in owner-only `/users/{userId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Item Create**: Add `isAdmin: true` to an `InventoryItem` payload → Rejected by `hasOnly(...)`.
2. **Owner Spoofing on Workspace Create**: Set `ownerId: "victim_uid"` → Rejected by `incoming().ownerId == request.auth.uid`.
3. **Privilege Escalation on Join**: Create member doc with `role: "owner"` using another workspace's invite code → Rejected by role check.
4. **Unverified Email Bypass**: Attempt write when `request.auth.token.email_verified == false` → Rejected by `isVerified()`.
5. **Blanket Invite Scraping**: `list` query on `/workspaceInvites` → Rejected by `allow list: if false;`.
6. **Cross-Workspace Loan Injection**: Create loan in workspace A with `itemId` that does not exist in workspace A → Rejected by `exists(...)`.
7. **Negative / Overflow Inventory**: Create item with `quantityAvailable: -5` or `quantityAvailable: 99999` → Rejected by `isValidItem`.
8. **Returned Loan Re-Opening**: Update a loan where `existing().status == 'returned'` to `'lent'` → Rejected by terminal state lock.
9. **Forged Timestamp**: Create loan with client timestamp `createdAt: Timestamp(2020-01-01)` → Rejected by `incoming().createdAt == request.time`.
10. **Value Poisoning on Update**: Update loan `dueDate` to a 5KB garbage string → Rejected by `isValidLoan` wrapping `allow update`.
11. **ID Poisoning**: Create item with 200-char ID containing invalid characters → Rejected by `isValidId(itemId)`.
12. **Creator Tampering**: Update an item to overwrite `createdBy` with another UID → Rejected by immutability check.
