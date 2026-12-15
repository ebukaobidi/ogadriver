# Driver Category Matrix (Phase 01B)

OgaDriver supports **three principal partner participation categories** within the single existing Partner app (`com.ogadriver.partner`) and existing `drivers` / `driver_vehicles` backend tables—no duplicate accounts or separate apps required.

| Attribute | Category A: Professional Hire Partner | Category B: Ride Partner | Category C: Dual-Service Partner |
| :--- | :--- | :--- | :--- |
| **Vehicle Requirement** | None (drives client-provided vehicles) | Eligible vehicle (personal, employer/company, authorized rental, hire-purchase, or approved arrangement) | Eligible vehicle (for ride leg); may also drive client vehicles for hire leg |
| **Existing UI Capture** | `DriverStatusScreen.js`: `driverStatus = 'no_car'` + `workPreferences` | `DriverStatusScreen.js`: `driverStatus = 'with_car'` + `ownershipType` (`personal`/`employer`/`rental_hp`) | `DriverStatusScreen.js`: `driverStatus = 'with_car'` + both `rideTrips` and hire `workPreferences` enabled |
| **Permitted Services** | Private/corporate employment; hourly, daily, temporary, long-term driving contracts | On-demand street rides & transportation dispatch | Both Professional Hire AND Ride services |
| **Registration Fee** | **Free (₦0)** | **Free (₦0)** | **Free (₦0)** |
| **Commercial Model** | Activity-based: **₦150** open job application; **₦1,000** direct contract acceptance | Subscription-based: **₦300** daily ride access OR existing approved **₦6,000** monthly pass (weekly ₦1,750 if retained) | **Activity-based:** ₦150/₦1,000 for hire activities; ₦300 daily / ₦6,000 monthly for ride access |
| **Ride Subscription Required?** | **No** (must never be forced to buy a ride pass to apply for jobs) | **Yes** (contextually when going online / accepting rides) | **Only for ride activities** (does not waive hire fees) |
| **Minimum Wallet Deposit** | **₦5,000** (only when funding is needed) | **₦5,000** (only when funding is needed) | **₦5,000** (only when funding is needed; single shared wallet) |
| **Qualification Independence** | Professional qualification only | Professional + Vehicle qualification | Independent: can work Professional Hire even if vehicle docs expire, and vice versa if qualified |

**Key Rule:** Vehicle ownership (`has_vehicle`) must **never** lock a driver out of Professional Hire opportunities. Commercial charges are governed strictly by the **activity performed**, not by vehicle ownership.
