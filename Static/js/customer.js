const slotGrid = document.getElementById("slotGrid");
const totalSlotsElement = document.getElementById("totalSlots");
const availableSlotsElement = document.getElementById("availableSlots");
const occupiedSlotsElement = document.getElementById("occupiedSlots");
const hourlyRateElement = document.getElementById("hourlyRate");

const selectedSlotInput = document.getElementById("selectedSlot");
const startTimeInput = document.getElementById("startTime");
const endTimeInput = document.getElementById("endTime");

const estimatedPriceElement = document.getElementById("estimatedPrice");
const bookingRateElement = document.getElementById("bookingRate");

const bookingForm = document.getElementById("bookingForm");
const bookingMessage = document.getElementById("bookingMessage");
const slotMessage = document.getElementById("slotMessage");

const bookingTableBody = document.getElementById("bookingTableBody");

let selectedSlotId = null;
let selectedSlotNumber = null;
let hourlyRate = 40;


// ==========================================
// API HELPER
// ==========================================

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong.");
    }

    return data;
}


// ==========================================
// LOAD PARKING SLOTS
// ==========================================

async function loadSlots() {
    try {
        const data = await apiRequest("/api/customer/slots");
        const slots = data.slots || [];

        const available = slots.filter(
            slot => slot.status === "AVAILABLE"
        ).length;

        const occupied = slots.length - available;

        totalSlotsElement.textContent = slots.length;
        availableSlotsElement.textContent = available;
        occupiedSlotsElement.textContent = occupied;

        slotGrid.innerHTML = "";

        slots.forEach(slot => {
            const isAvailable = slot.status === "AVAILABLE";

            const card = document.createElement("button");
            card.type = "button";
            card.className = `parking-slot ${isAvailable ? "available" : "occupied"}`;
            card.dataset.slotId = slot.id;

            card.innerHTML = `
                <div class="slot-number">${slot.slot_number}</div>
                <div class="slot-status">
                    ${isAvailable ? "AVAILABLE" : "OCCUPIED"}
                </div>
            `;

            card.disabled = !isAvailable;

            if (isAvailable) {
                card.addEventListener("click", () => selectSlot(slot, card));
            }

            slotGrid.appendChild(card);
        });

    } catch (error) {
        slotGrid.innerHTML = "<p>Unable to load parking spaces.</p>";
        console.error(error);
    }
}


// ==========================================
// SELECT SLOT
// ==========================================

function selectSlot(slot, selectedCard) {
    document.querySelectorAll(".parking-slot").forEach(card => {
        card.classList.remove("selected");
    });

    selectedCard.classList.add("selected");

    selectedSlotId = slot.id;
    selectedSlotNumber = slot.slot_number;
    selectedSlotInput.value = slot.slot_number;

    bookingMessage.textContent =
        `Parking space ${slot.slot_number} selected.`;

    bookingMessage.className = "message success";

    document.getElementById("booking").scrollIntoView({
        behavior: "smooth"
    });
}


// ==========================================
// LOAD PRICING
// ==========================================

async function loadPricing() {
    try {
        const data = await apiRequest("/api/customer/pricing");

        hourlyRate = Number(data.hourly_rate);

        hourlyRateElement.textContent =
            `${data.currency_symbol}${hourlyRate}`;

        bookingRateElement.textContent =
            `${data.currency_symbol}${hourlyRate}/hour`;

        calculatePrice();

    } catch (error) {
        console.error("Pricing error:", error);
    }
}


// ==========================================
// CALCULATE PRICE
// ==========================================

function calculatePrice() {
    const startValue = startTimeInput.value;
    const endValue = endTimeInput.value;

    if (!startValue || !endValue) {
        estimatedPriceElement.textContent = "₹0";
        return;
    }

    const start = new Date(startValue);
    const end = new Date(endValue);

    if (end <= start) {
        estimatedPriceElement.textContent = "₹0";
        return;
    }

    const durationHours = Math.ceil(
        (end - start) / (1000 * 60 * 60)
    );

    estimatedPriceElement.textContent =
        `₹${durationHours * hourlyRate}`;
}

startTimeInput.addEventListener("change", calculatePrice);
endTimeInput.addEventListener("change", calculatePrice);


// ==========================================
// MINIMUM TIME
// ==========================================

function setMinimumTime() {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5);

    const localDateTime = new Date(
        now.getTime() - now.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);

    startTimeInput.min = localDateTime;
    endTimeInput.min = localDateTime;
}

setMinimumTime();


// ==========================================
// CREATE BOOKING
// ==========================================

bookingForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!selectedSlotId) {
        bookingMessage.textContent =
            "Please select an available parking space.";
        bookingMessage.className = "message error";
        return;
    }

    if (!startTimeInput.value || !endTimeInput.value) {
        bookingMessage.textContent =
            "Please select both start and end times.";
        bookingMessage.className = "message error";
        return;
    }

    const start = new Date(startTimeInput.value);
    const end = new Date(endTimeInput.value);

    if (end <= start) {
        bookingMessage.textContent =
            "End time must be later than start time.";
        bookingMessage.className = "message error";
        return;
    }

    const bookButton = document.getElementById("bookButton");

    bookButton.disabled = true;
    bookButton.textContent = "Creating booking...";

    try {
        const result = await apiRequest("/api/customer/bookings", {
            method: "POST",
            body: JSON.stringify({
                slot_id: selectedSlotId,
                start_time: start.toISOString(),
                end_time: end.toISOString()
            })
        });

        bookingMessage.textContent =
            `Booking #${result.booking.booking_id} created successfully. ` +
            `Amount: ₹${result.booking.amount}. ` +
            `Please complete payment below.`;

        bookingMessage.className = "message success";

        bookingForm.reset();

        selectedSlotId = null;
        selectedSlotNumber = null;
        selectedSlotInput.value = "";

        estimatedPriceElement.textContent = "₹0";

        await loadSlots();
        await loadBookings();

    } catch (error) {
        bookingMessage.textContent = error.message;
        bookingMessage.className = "message error";

    } finally {
        bookButton.disabled = false;
        bookButton.textContent = "Continue to Booking";
    }
});


// ==========================================
// PAYMENT
// ==========================================

async function payForBooking(bookingId, amount, slotNumber) {
    closePaymentModal();

    const modal = document.createElement("div");
    modal.className = "payment-modal-overlay";
    modal.id = "paymentModal";
    modal.innerHTML = `
        <div class="payment-modal" role="dialog" aria-modal="true" aria-labelledby="paymentModalTitle">
            <button type="button" class="payment-modal-close" aria-label="Close">&times;</button>
            <div class="payment-modal-header">
                <div class="payment-modal-icon">↗</div>
                <p class="payment-eyebrow">SECURE CHECKOUT</p>
                <h2 id="paymentModalTitle">Complete your payment</h2>
                <p>Confirm your parking booking details below.</p>
            </div>
            <div class="payment-booking-summary">
                <div><span>Booking ID</span><strong>#${bookingId}</strong></div>
                <div><span>Parking slot</span><strong>${slotNumber}</strong></div>
                <div class="payment-total"><span>Total amount</span><strong>₹${Number(amount).toFixed(2)}</strong></div>
            </div>
            <p class="payment-method-heading">Choose payment method</p>
            <div class="payment-method-options">
                <button type="button" class="payment-method-option selected" data-method="UPI">
                    <span class="payment-method-icon">⌁</span>
                    <span><strong>UPI</strong><small>Pay using UPI</small></span>
                    <span class="payment-method-check">✓</span>
                </button>
                <button type="button" class="payment-method-option" data-method="CARD">
                    <span class="payment-method-icon">▣</span>
                    <span><strong>Card</strong><small>Credit or debit card</small></span>
                    <span class="payment-method-check">✓</span>
                </button>
                <button type="button" class="payment-method-option" data-method="CASH">
                    <span class="payment-method-icon">₹</span>
                    <span><strong>Cash</strong><small>Pay at the parking desk</small></span>
                    <span class="payment-method-check">✓</span>
                </button>
            </div>
            <div class="payment-modal-error" role="alert"></div>
            <button type="button" class="payment-submit-button">
                <span>Pay ₹${Number(amount).toFixed(2)}</span><span>→</span>
            </button>
            <div class="payment-modal-footnote">🔒 Secure simulated payment · ParkEase</div>
        </div>
    `;
    document.body.appendChild(modal);

    let selectedMethod = "UPI";
    const methodButtons = modal.querySelectorAll(".payment-method-option");
    const payButton = modal.querySelector(".payment-submit-button");
    const errorBox = modal.querySelector(".payment-modal-error");

    function selectMethod(method) {
        selectedMethod = method;
        methodButtons.forEach(button => {
            button.classList.toggle("selected", button.dataset.method === method);
        });
        errorBox.textContent = "";
    }

    methodButtons.forEach(button => {
        button.addEventListener("click", () => selectMethod(button.dataset.method));
    });

    modal.querySelector(".payment-modal-close").addEventListener("click", closePaymentModal);
    modal.addEventListener("click", event => {
        if (event.target === modal) closePaymentModal();
    });

    payButton.addEventListener("click", async () => {
        payButton.disabled = true;
        payButton.innerHTML = `<span class="payment-spinner"></span><span>Processing payment...</span>`;
        errorBox.textContent = "";

        try {
            const result = await apiRequest(`/api/customer/bookings/${bookingId}/pay`, {
                method: "POST",
                body: JSON.stringify({ payment_method: selectedMethod })
            });

            const payment = result.payment;
            modal.querySelector(".payment-modal").innerHTML = `
                <button type="button" class="payment-modal-close" aria-label="Close">&times;</button>
                <div class="payment-success-icon">✓</div>
                <p class="payment-eyebrow">PAYMENT COMPLETED</p>
                <h2 class="payment-success-title">Payment successful!</h2>
                <p class="payment-success-subtitle">Your parking booking is confirmed.</p>
                <div class="payment-receipt">
                    <div><span>Booking ID</span><strong>#${payment.booking_id}</strong></div>
                    <div><span>Parking slot</span><strong>${slotNumber}</strong></div>
                    <div><span>Amount paid</span><strong>₹${Number(payment.amount).toFixed(2)}</strong></div>
                    <div><span>Payment method</span><strong>${payment.payment_method}</strong></div>
                    <div class="receipt-reference"><span>Transaction reference</span><strong>${payment.transaction_ref}</strong></div>
                </div>
                <div class="payment-success-note">✓ Booking status updated to CONFIRMED</div>
                <button type="button" class="payment-submit-button payment-done-button">Done</button>
            `;
            modal.querySelector(".payment-modal-close").addEventListener("click", closePaymentModal);
            modal.querySelector(".payment-done-button").addEventListener("click", closePaymentModal);
            await loadBookings();
            await loadSlots();
        } catch (error) {
            payButton.disabled = false;
            payButton.innerHTML = `<span>Pay ₹${Number(amount).toFixed(2)}</span><span>→</span>`;
            errorBox.textContent = error.message || "Payment failed. Please try again.";
        }
    });
}

function closePaymentModal() {
    const existing = document.getElementById("paymentModal");
    if (existing) existing.remove();
}

// ==========================================
// LOAD BOOKING HISTORY
// ==========================================

async function loadBookings() {
    try {
        const data = await apiRequest("/api/customer/bookings");
        const bookings = data.bookings || [];

        bookingTableBody.innerHTML = "";

        if (bookings.length === 0) {
            bookingTableBody.innerHTML = `
                <tr>
                    <td colspan="7">No bookings found.</td>
                </tr>
            `;
            return;
        }

        bookings.forEach(booking => {
            const row = document.createElement("tr");

            const status = booking.status.toLowerCase();

            const canCancel = [
                "PENDING_PAYMENT",
                "CONFIRMED"
            ].includes(booking.status);

            const canPay = booking.status === "PENDING_PAYMENT";

            row.innerHTML = `
                <td>#${booking.id}</td>
                <td>${booking.slot_number}</td>
                <td>${formatDate(booking.start_time)}</td>
                <td>${formatDate(booking.end_time)}</td>
                <td>₹${Number(booking.amount).toFixed(2)}</td>
                <td>
                    <span class="status-badge status-${status}">
                        ${booking.status.replaceAll("_", " ")}
                    </span>
                </td>
                <td>
                    ${
                        canPay
                        ? `<button class="pay-booking-button"
                            data-booking-id="${booking.id}"
                            data-amount="${booking.amount}"
                            data-slot="${booking.slot_number}">
                            Pay Now
                           </button>`
                        : ""
                    }

                    ${
                        canCancel
                        ? `<button class="cancel-booking-button"
                            data-booking-id="${booking.id}">
                            Cancel
                           </button>`
                        : ""
                    }

                    ${
                        booking.status === "CONFIRMED"
                        ? `<span class="paid-label">PAID ✓</span>`
                        : ""
                    }

                    ${
                        booking.status === "CANCELLED"
                        ? "-"
                        : ""
                    }
                </td>
            `;

            bookingTableBody.appendChild(row);
        });


        // PAY NOW BUTTONS
        document.querySelectorAll(".pay-booking-button")
            .forEach(button => {

                button.addEventListener("click", () => {
                    payForBooking(
                        button.dataset.bookingId,
                        button.dataset.amount,
                        button.dataset.slot
                    );
                });
            });


        // CANCEL BUTTONS
        document.querySelectorAll(".cancel-booking-button")
            .forEach(button => {

                button.addEventListener("click", async () => {
                    const bookingId = button.dataset.bookingId;

                    if (!confirm(
                        `Are you sure you want to cancel booking #${bookingId}?`
                    )) {
                        return;
                    }

                    await cancelBooking(bookingId);
                });
            });

    } catch (error) {
        bookingTableBody.innerHTML = `
            <tr>
                <td colspan="7">Unable to load booking history.</td>
            </tr>
        `;

        console.error(error);
    }
}


// ==========================================
// CANCEL BOOKING
// ==========================================

async function cancelBooking(bookingId) {
    try {
        await apiRequest(
            `/api/customer/bookings/${bookingId}/cancel`,
            {
                method: "POST",
                body: JSON.stringify({})
            }
        );

        alert("Booking cancelled successfully.");

        await loadBookings();
        await loadSlots();

    } catch (error) {
        alert(error.message);
    }
}


// ==========================================
// DATE FORMATTING
// ==========================================

function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}


// ==========================================
// REFRESH BUTTONS
// ==========================================

document.getElementById("refreshSlots")
    .addEventListener("click", loadSlots);

document.getElementById("refreshBookings")
    .addEventListener("click", loadBookings);


// ==========================================
// LOGOUT
// ==========================================

document.getElementById("logoutButton")
    .addEventListener("click", async () => {

        try {
            await apiRequest("/api/auth/logout", {
                method: "POST",
                body: JSON.stringify({})
            });

            window.location.href = "/login";

        } catch (error) {
            window.location.href = "/login";
        }
    });


// ==========================================
// INITIALIZE
// ==========================================

loadSlots();
loadPricing();
loadBookings();