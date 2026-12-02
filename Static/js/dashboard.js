
async function loadParkingData() {
    const message = document.getElementById("systemMessage");

    try {
        const response = await fetch("/api/slots", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Unable to load parking information.");
        }

        const data = await response.json();

        document.getElementById("totalSlots").textContent = data.total;
        document.getElementById("occupiedSlots").textContent = data.occupied;
        document.getElementById("availableSlots").textContent = data.available;

        const reservedElement = document.getElementById("reservedSlots");

        if (reservedElement) {
            reservedElement.textContent = data.reserved || 0;
        }

        const slotContainer = document.getElementById("slotGrid");
        slotContainer.innerHTML = "";

        for (const [slotNumber, details] of Object.entries(data.slots)) {
            const status = details.status.toLowerCase();

            const card = document.createElement("div");
            card.className = `slot-card ${status}`;

            const heading = document.createElement("h3");
            heading.textContent = slotNumber;

            const statusText = document.createElement("p");
            statusText.textContent = details.status;

            const statusButton = document.createElement("button");
            statusButton.className = "manual-slot-button";

            if (details.status === "AVAILABLE") {
                statusButton.textContent = "Mark Occupied";
                statusButton.dataset.newStatus = "OCCUPIED";

            } else if (details.status === "RESERVED") {
                statusButton.textContent = "Reserved";
                statusButton.disabled = true;

            } else {
                statusButton.textContent = "Mark Available";
                statusButton.dataset.newStatus = "AVAILABLE";
            }

            if (!statusButton.disabled) {
                statusButton.addEventListener("click", () => {
                    updateSlotStatus(
                        slotNumber,
                        statusButton.dataset.newStatus
                    );
                });
            }

            card.appendChild(heading);
            card.appendChild(statusText);
            card.appendChild(statusButton);

            slotContainer.appendChild(card);
        }

        message.textContent = "Parking information updated successfully.";

    } catch (error) {
        message.textContent = error.message;
    }
}


    async function updateSlotStatus(slotNumber, newStatus) {
    const message = document.getElementById("systemMessage");

    try {
        const response = await fetch(
            `/api/admin/slots/${slotNumber}/status`,
            {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    status: newStatus
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to update slot status.");
        }

        message.textContent = data.message;

        // Refresh slot cards and statistics
        await loadParkingData();

    } catch (error) {
        message.textContent = error.message;
        alert(error.message);
    }
}


// ==========================================
// ADMIN BOOKING MANAGEMENT
// ==========================================

let allBookings = [];


async function loadAdminBookings() {
    const tableBody = document.getElementById("bookingTableBody");
    const message = document.getElementById("bookingMessage");

    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="8" class="table-message">
                Loading bookings...
            </td>
        </tr>
    `;

    try {
        const response = await fetch("/api/admin/bookings", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Unable to load bookings.");
        }

        const data = await response.json();

        allBookings = data.bookings || [];

        renderBookings();

        if (message) {
            message.textContent =
                `Showing ${allBookings.length} booking(s).`;
        }

    } catch (error) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="table-message error-message">
                    ${error.message}
                </td>
            </tr>
        `;

        if (message) {
            message.textContent = "Booking data could not be loaded.";
        }
    }
}
// ==========================================
// ADMIN CUSTOMER MANAGEMENT
// ==========================================

let allCustomers = [];

async function loadAdminCustomers() {
    const tableBody = document.getElementById("customerTableBody");
    const message = document.getElementById("customerMessage");

    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="5" class="table-message">
                Loading customers...
            </td>
        </tr>
    `;

    try {
        const response = await fetch("/api/admin/customers", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Unable to load customers.");
        }

        const data = await response.json();
        allCustomers = data.customers || [];

        renderCustomers();

        if (message) {
            message.textContent =
                `Total registered customers: ${data.total}`;
        }

    } catch (error) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-message error-message">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        if (message) {
            message.textContent = "Customer data could not be loaded.";
        }
    }
}


function renderCustomers() {
    const tableBody = document.getElementById("customerTableBody");
    const searchInput = document.getElementById("customerSearch");

    if (!tableBody) return;

    const searchText = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const filteredCustomers = allCustomers.filter(customer => {
        const searchableText = [
            customer.id,
            customer.name,
            customer.email
        ].join(" ").toLowerCase();

        return searchableText.includes(searchText);
    });

    tableBody.innerHTML = "";

    if (filteredCustomers.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-message">
                    No customers found.
                </td>
            </tr>
        `;
        return;
    }

    filteredCustomers.forEach(customer => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>#${customer.id}</td>
            <td>
                <strong>${escapeHTML(customer.name || "-")}</strong>
            </td>
            <td>${escapeHTML(customer.email || "-")}</td>
            <td>${formatDate(customer.created_at)}</td>
            <td>
                <span class="slot-badge">
                    ${customer.total_bookings || 0}
                </span>
            </td>
        `;

        tableBody.appendChild(row);
    });
}


function filterCustomers() {
    renderCustomers();
}

// Render booking table
function renderBookings() {
    const tableBody = document.getElementById("bookingTableBody");
    const searchInput = document.getElementById("bookingSearch");
    const statusFilter = document.getElementById("bookingStatusFilter");

    if (!tableBody) return;

    const searchText = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const selectedStatus = statusFilter
        ? statusFilter.value
        : "ALL";

    const filteredBookings = allBookings.filter(booking => {

        const searchableText = [
            booking.booking_id,
            booking.customer_name,
            booking.customer_email,
            booking.slot_number
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchText);

        const matchesStatus =
            selectedStatus === "ALL" ||
            booking.booking_status === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    tableBody.innerHTML = "";

    if (filteredBookings.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="table-message">
                    No bookings found.
                </td>
            </tr>
        `;
        return;
    }

    filteredBookings.forEach(booking => {

        const row = document.createElement("tr");

        const bookingCell = document.createElement("td");
        bookingCell.innerHTML = `
            <strong>#${booking.booking_id}</strong>
        `;

        const customerCell = document.createElement("td");
        customerCell.innerHTML = `
            <div class="customer-name">
                ${escapeHTML(booking.customer_name || "Unknown")}
            </div>
            <div class="customer-email">
                ${escapeHTML(booking.customer_email || "")}
            </div>
        `;

        const slotCell = document.createElement("td");
        slotCell.innerHTML = `
            <span class="slot-badge">
                ${escapeHTML(booking.slot_number || "-")}
            </span>
        `;

        const scheduleCell = document.createElement("td");
        scheduleCell.innerHTML = `
            <div>${formatDate(booking.start_time)}</div>
            <div class="schedule-end">
                to ${formatDate(booking.end_time)}
            </div>
        `;

        const amountCell = document.createElement("td");
        amountCell.innerHTML = `
            <strong>₹${Number(booking.amount || 0).toFixed(2)}</strong>
        `;

        const paymentCell = document.createElement("td");
        paymentCell.innerHTML = `
            <span class="status-badge ${getStatusClass(booking.payment_status)}">
                ${escapeHTML(booking.payment_status || "UNPAID")}
            </span>
            <div class="payment-method">
                ${escapeHTML(booking.payment_method || "-")}
            </div>
        `;

        const statusCell = document.createElement("td");
        statusCell.innerHTML = `
            <span class="status-badge ${getStatusClass(booking.booking_status)}">
                ${escapeHTML(booking.booking_status || "UNKNOWN")}
            </span>
        `;

        const actionCell = document.createElement("td");

        if (
            booking.booking_status === "CONFIRMED" ||
            booking.booking_status === "PENDING_PAYMENT"
        ) {
            const cancelButton = document.createElement("button");

            cancelButton.className = "cancel-booking-button";
            cancelButton.textContent = "Cancel";
            cancelButton.dataset.bookingId = booking.booking_id;

            cancelButton.addEventListener("click", () => {
                cancelAdminBooking(booking.booking_id);
            });

            actionCell.appendChild(cancelButton);

        } else {
            actionCell.textContent = "-";
        }

        row.appendChild(bookingCell);
        row.appendChild(customerCell);
        row.appendChild(slotCell);
        row.appendChild(scheduleCell);
        row.appendChild(amountCell);
        row.appendChild(paymentCell);
        row.appendChild(statusCell);
        row.appendChild(actionCell);

        tableBody.appendChild(row);
    });
}

let allPayments = [];

async function loadAdminPayments() {
    const tableBody = document.getElementById("paymentTableBody");
    const message = document.getElementById("paymentMessage");

    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="9" class="table-message">Loading payment records...</td>
        </tr>
    `;

    try {
        const response = await fetch("/api/admin/payments", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Unable to load payment records.");
        }

        const data = await response.json();

        allPayments = data.payments || [];

        document.getElementById("totalRevenue").textContent =
            new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR"
            }).format(data.total_revenue || 0);

        document.getElementById("successfulPayments").textContent =
            data.successful_payments || 0;

        document.getElementById("totalTransactions").textContent =
            data.total_transactions || 0;

        renderPayments();

        if (message) {
            message.textContent = "Payment records loaded successfully.";
        }

    } catch (error) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="table-message error-message">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        if (message) {
            message.textContent = "Unable to load payment data.";
        }
    }
}


function renderPayments() {
    const tableBody = document.getElementById("paymentTableBody");
    const searchInput = document.getElementById("paymentSearch");
    const statusFilter = document.getElementById("paymentStatusFilter");

    if (!tableBody) return;

    const searchText = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const selectedStatus = statusFilter
        ? statusFilter.value
        : "ALL";

    const filteredPayments = allPayments.filter(payment => {

        const searchableText = [
            payment.payment_id,
            payment.booking_id,
            payment.customer_name,
            payment.customer_email,
            payment.slot_number,
            payment.payment_method,
            payment.transaction_ref,
            payment.payment_status
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchText);

        const matchesStatus =
            selectedStatus === "ALL" ||
            payment.payment_status === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    tableBody.innerHTML = "";

    if (filteredPayments.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="table-message">
                    No payment records found.
                </td>
            </tr>
        `;
        return;
    }

    filteredPayments.forEach(payment => {

        const row = document.createElement("tr");

        const amount = new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR"
        }).format(payment.amount || 0);

        const status = payment.payment_status || "UNKNOWN";

        const statusClass = status.toLowerCase().replace(/\s+/g, "-");

        const paymentDate = payment.created_at
            ? formatDate(payment.created_at)
            : "-";

        row.innerHTML = `
            <td>#${payment.payment_id}</td>

            <td>
                <strong>${escapeHTML(payment.customer_name || "-")}</strong>
                <br>
                <small>${escapeHTML(payment.customer_email || "")}</small>
            </td>

            <td>#${payment.booking_id}</td>

            <td>${escapeHTML(payment.slot_number || "-")}</td>

            <td><strong>${amount}</strong></td>

            <td>${escapeHTML(payment.payment_method || "-")}</td>

            <td>
                <span class="slot-badge ${statusClass}">
                    ${escapeHTML(status)}
                </span>
            </td>

            <td>${escapeHTML(payment.transaction_ref || "-")}</td>

            <td>${escapeHTML(paymentDate)}</td>
        `;

        tableBody.appendChild(row);
    });
}


function filterPayments() {
    renderPayments();
}

// Admin cancel booking
async function cancelAdminBooking(bookingId) {

    const confirmed = confirm(
        `Are you sure you want to cancel booking #${bookingId}?`
    );

    if (!confirmed) return;

    const message = document.getElementById("bookingMessage");

    try {
        const response = await fetch(
            `/api/admin/bookings/${bookingId}/cancel`,
            {
                method: "POST",
                credentials: "same-origin"
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to cancel booking.");
        }

        if (message) {
            message.textContent = data.message;
        }

        await loadAdminBookings();
        await loadParkingData();

    } catch (error) {
        if (message) {
            message.textContent = error.message;
        }

        alert(error.message);
    }
}


// Search helper
function filterBookings() {
    renderBookings();
}


// ==========================================
// HELPERS
// ==========================================

function escapeHTML(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function getStatusClass(status) {
    if (!status) return "status-unknown";

    return String(status)
        .toLowerCase()
        .replaceAll("_", "-");
}


function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}


// ==========================================
// LOGOUT
// ==========================================

async function logout() {
    try {
        await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin"
        });

        window.location.href = "/login";

    } catch (error) {
        alert("Unable to log out. Please try again.");
    }
}


// ==========================================
// SIDEBAR NAVIGATION
// ==========================================

function setupNavigation() {

    const navLinks = document.querySelectorAll(".nav-link");

    navLinks.forEach(link => {

        link.addEventListener("click", () => {

            navLinks.forEach(nav => {
                nav.classList.remove("active");
            });

            link.classList.add("active");
        });
    });
}

// ==========================================
// ADMIN PAYMENT MANAGEMENT
// ==========================================

async function loadAdminPayments() {
    const tableBody = document.getElementById("paymentTableBody");
    const message = document.getElementById("paymentMessage");

    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="9" class="table-message">Loading payment records...</td>
        </tr>
    `;

    try {
        const response = await fetch("/api/admin/payments", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Unable to load payment records.");
        }

        const data = await response.json();
        allPayments = data.payments || [];

        document.getElementById("totalRevenue").textContent =
            new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR"
            }).format(data.total_revenue || 0);

        document.getElementById("successfulPayments").textContent =
            data.successful_payments || 0;

        document.getElementById("totalTransactions").textContent =
            data.total_transactions || 0;

        renderPayments();

        if (message) {
            message.textContent = "Payment records loaded successfully.";
        }

    } catch (error) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="table-message error-message">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        if (message) {
            message.textContent = "Unable to load payment data.";
        }
    }
}

function renderPayments() {
    const tableBody = document.getElementById("paymentTableBody");
    const searchInput = document.getElementById("paymentSearch");
    const statusFilter = document.getElementById("paymentStatusFilter");

    if (!tableBody) return;

    const searchText = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const selectedStatus = statusFilter
        ? statusFilter.value
        : "ALL";

    const filteredPayments = allPayments.filter(payment => {
        const searchableText = [
            payment.payment_id,
            payment.booking_id,
            payment.customer_name,
            payment.customer_email,
            payment.slot_number,
            payment.payment_method,
            payment.transaction_ref,
            payment.payment_status
        ].join(" ").toLowerCase();

        return searchableText.includes(searchText) &&
            (selectedStatus === "ALL" ||
             payment.payment_status === selectedStatus);
    });

    tableBody.innerHTML = "";

    if (filteredPayments.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="table-message">
                    No payment records found.
                </td>
            </tr>
        `;
        return;
    }

    filteredPayments.forEach(payment => {
        const row = document.createElement("tr");

        const amount = new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR"
        }).format(payment.amount || 0);

        const status = payment.payment_status || "UNKNOWN";
        const statusClass = status.toLowerCase().replace(/\s+/g, "-");

        const paymentDate = payment.created_at
            ? formatDate(payment.created_at)
            : "-";

        row.innerHTML = `
            <td>#${payment.payment_id}</td>
            <td>
                <strong>${escapeHTML(payment.customer_name || "-")}</strong>
                <br>
                <small>${escapeHTML(payment.customer_email || "")}</small>
            </td>
            <td>#${payment.booking_id}</td>
            <td>${escapeHTML(payment.slot_number || "-")}</td>
            <td><strong>${amount}</strong></td>
            <td>${escapeHTML(payment.payment_method || "-")}</td>
            <td>
                <span class="slot-badge ${statusClass}">
                    ${escapeHTML(status)}
                </span>
            </td>
            <td>${escapeHTML(payment.transaction_ref || "-")}</td>
            <td>${escapeHTML(paymentDate)}</td>
        `;

        tableBody.appendChild(row);
    });
}

function filterPayments() {
    renderPayments();
}

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    loadParkingData();
    loadAdminBookings();
    loadAdminCustomers();
    loadAdminPayments();

    setupNavigation();

    const paymentSearch = document.getElementById("paymentSearch");
const paymentStatusFilter = document.getElementById("paymentStatusFilter");
const refreshPayments = document.getElementById("refreshPayments");

if (paymentSearch) {
    paymentSearch.addEventListener("input", filterPayments);
}

if (paymentStatusFilter) {
    paymentStatusFilter.addEventListener("change", filterPayments);
}

if (refreshPayments) {
    refreshPayments.addEventListener("click", loadAdminPayments);
}

    const customerSearch = document.getElementById("customerSearch");
const refreshCustomers = document.getElementById("refreshCustomers");

if (customerSearch) {
    customerSearch.addEventListener("input", filterCustomers);
}

if (refreshCustomers) {
    refreshCustomers.addEventListener("click", loadAdminCustomers);
}

    const searchInput = document.getElementById("bookingSearch");
    const statusFilter = document.getElementById("bookingStatusFilter");
    const refreshButton = document.getElementById("refreshBookings");
    const logoutButton = document.getElementById("logoutButton");

    if (searchInput) {
        searchInput.addEventListener("input", filterBookings);
    }

    if (statusFilter) {
        statusFilter.addEventListener("change", filterBookings);
    }

    if (refreshButton) {
        refreshButton.addEventListener("click", loadAdminBookings);
    }

    if (logoutButton) {
        logoutButton.addEventListener("click", logout);
    }

    // Refresh parking information periodically
    setInterval(loadParkingData, 5000);
});
