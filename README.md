# Monish Cabs — Full-stack Taxi Booking Website

## Requirements
- Node.js 18 or newer
- Antigravity IDE (or another code editor)

## Run locally
1. Extract the project ZIP and open the `Monish-Cabs` folder in Antigravity.
2. Open the integrated terminal.
3. Run `npm install`.
4. Copy `.env.example` to a new file named `.env`.
5. Change `SESSION_SECRET` to a long random secret and change `ADMIN_PASSWORD` to your own strong password.
6. Run `npm start`.
7. Visit `http://localhost:3000`.
8. Admin dashboard: `http://localhost:3000/admin`.

## Default local admin login — change before using
- Username: `admin`
- Password: `ChangeThisPassword123!`

Credentials are read from `.env`. Never publish or share `.env`.

## Included
- Responsive taxi business homepage
- Booking form for local, outstation and airport trips
- Customer name, phone, route, date/time, passenger count and car category
- Express backend with server-side validation and basic rate limiting
- Booking data saved in `data/bookings.json`
- Admin login and dashboard; admin can review requests and update status
- Supplied phone and email shown on the website

## Before launching publicly
- Replace sample photos and verify that the car categories match the vehicle you actually own or can provide.
- Add your real operating city/service area, working hours and final pricing policy.
- This version treats submissions as booking requests, not confirmed rides. Contact the customer to confirm availability and final fare.
- No online payment, SMS/email notification, live GPS tracking or driver app is included yet.
- JSON files and Express's default in-memory session store are suitable only as a local starter. For production, use a persistent database and session store, HTTPS, backups, secure environment secrets and a privacy notice.
- Check local commercial vehicle permits, insurance, tax and driver requirements before offering paid taxi rides.
