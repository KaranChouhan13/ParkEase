
async function sendRequest(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Something went wrong.");
    }

    return result;
}


const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const message = document.getElementById("message");

        try {
            const result = await sendRequest("/api/auth/login", {
                email: document.getElementById("email").value,
                password: document.getElementById("password").value
            });

            message.textContent = "Login successful.";

            if (result.user.role === "ADMIN") {
                window.location.href = "/admin/dashboard";
            } else {
                window.location.href = "/customer/dashboard";
            }

        } catch (error) {
            message.textContent = error.message;
        }
    });
}


const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const message = document.getElementById("message");

        try {
            const result = await sendRequest("/api/auth/register", {
                name: document.getElementById("name").value,
                email: document.getElementById("email").value,
                password: document.getElementById("password").value
            });

            message.textContent = result.message;

             registerForm.reset();

             setTimeout(() => {
              window.location.href = "/login";
             }, 1200);
        } catch (error) {
            message.textContent = error.message;
        }
    });
}
