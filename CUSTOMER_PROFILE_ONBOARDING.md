# First-time customer profile onboarding

This redemption frontend now checks the customer's profile after a successful customer OTP verification.

- New user (code + OTP): the Name / Email / verified mobile page opens, then the code is mapped and the RewardCard opens.
- New user (mobile number + OTP): the same Name / Email page opens. If the account already has mapped codes, ChooseReward opens after saving; if no code is mapped yet, the code-entry page opens.
- Returning user with a saved profile: the profile page is skipped.
- The mobile number shown on the form is read-only and is not sent in the profile request; the backend reads it from the verified CUSTOMER JWT.

## Backend endpoints required

- `GET /api/customer-profile/me` — returns `profileExists` and the customer's profile.
- `POST /api/customer-profile` — accepts `{ "name": "...", "email": "..." }` and uses the verified JWT to identify the phone number.

The profile page is shown only after an OTP-protected flow. The existing WITHOUT_OTP code redemption path is unchanged because it does not establish a verified customer phone number.

## Run

1. Run the database SQL migration from the backend update package.
2. Deploy/restart the backend update package.
3. In this project folder run `npm install` and then `npm run dev` (or `npm run build`).
4. Set `VITE_API_URL` to your backend URL when not using `http://localhost:8080`.
