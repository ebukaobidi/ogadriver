# Contextual Payment Experience & Action Recovery Design (Phase 01B)

## 1. Governing UX Principle
**Register freely -> Discover opportunities -> Qualify professionally -> Pay contextually.**  
Never flash a ₦5,000 deposit modal immediately after registration, never auto-redirect to Paystack on signup, and never use fake countdowns or coercive copy.

---

## 2. Contextual Bottom-Sheet Prompts (Using Existing Brand Design Language)

### 2.1 Open Job Application — Insufficient Balance
- **Title:** `Insufficient wallet balance`
- **Body:** `You need ₦150 to apply for this job. Please fund your wallet to continue.`
- **Summary Rows:** Current available balance | Application fee: `₦150` | Minimum wallet deposit: `₦5,000`
- **Actions:** Primary `#059669` (`#00e588` dark): **Fund Wallet** | Secondary ghost: **Not Now**

### 2.2 Direct Contract Acceptance — Insufficient Balance
- **Title:** `Insufficient wallet balance`
- **Body:** `You need ₦1,000 to accept this contract. Please fund your wallet before continuing.`
- **Summary Rows:** Current available balance | Contract acceptance fee: `₦1,000` | Minimum wallet deposit: `₦5,000`
- **Actions:** **Fund Wallet** | **Not Now**

### 2.3 Ride Access Activation — No Active Subscription
- **Title:** `Activate your ride access`
- **Body:** `Choose a daily or monthly subscription to start accepting ride requests.`
- **Options:** Daily access `₦300` (24 hours) | Monthly pass `₦6,000` (30 days — Save 33%) | Current wallet balance
- **Actions:** **Activate Daily Access** | **View Monthly Plan** | **Not Now**
- **If Insufficient Balance for Daily:** `You need ₦300 to activate daily ride access. Please fund your wallet to continue.` (Minimum wallet deposit: `₦5,000`).

---

## 3. Contextual Wallet Funding & Action Recovery (10-Step Flow)

```mermaid
sequenceDiagram
    participant D as Driver
    participant App as Partner App
    participant API as Laravel API
    participant PS as Paystack
    D->>App: Tap Apply (₦150) / Accept (₦1,000) / Daily Pass (₦300)
    App->>API: Pre-check eligibility & wallet balance
    API-->>App: Eligible, Insufficient Balance
    App->>D: Show Contextual Bottom Sheet
    D->>App: Tap "Fund Wallet"
    App->>App: Persist pendingAction {type, targetId, amount}
    App->>PS: Open Paystack checkout (>= ₦5,000)
    PS-->>API: Webhook / Server Verify
    API-->>App: Confirmed Wallet Balance Updated
    App->>App: Return to original targetId & revalidate availability
    App->>D: Show Explicit Confirmation (Fee + Resulting Balance)
    D->>App: Tap Confirm
    App->>API: Atomic Deduction + Action Execution (Idempotency-Key)
    API-->>App: Success + Transaction Reference
```

**Edge Cases:**
- **Opportunity Expired During Funding:** Keep the funded ₦5,000+ in the driver's wallet, inform them the opportunity is no longer available, and deduct **₦0**.
- **Cancelled / Interrupted Payment:** Preserve `pendingAction` context; never display unconfirmed payment as successful.
- **No Auto-Deduction:** Funding a wallet never automatically buys a subscription or submits an application without explicit confirmation.
