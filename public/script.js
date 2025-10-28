document.addEventListener("DOMContentLoaded", () => {
  const createMeetingBtn = document.getElementById("createMeetingBtn");
  const output = document.getElementById("output");

  createMeetingBtn.addEventListener("click", async () => {
    output.innerHTML = "<p>Authorizing with Zoho...</p>";

    const authWindow = window.open("/auth", "_blank", "width=300,height=300");

    const waitForAuth = async () => {
      try {
        const res = await fetch("/create-meeting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });

        const data = await res.json();

        if (res.ok) {
          output.innerHTML = `
            <p><strong>Meeting Created!</strong></p>
            <p>Admin: <a href="${data.joinLink}" target="_blank">${data.joinLink}</a></p>
            <p>Join: <a href="${data.startLink}" target="_blank">${data.startLink}</a></p>
          `;
        } else {
          output.innerHTML = `<p style="color:red;">${data.error}</p>`;
        }
      } catch (err) {
        output.innerHTML = `<p style="color:red;">Error: ${err.message}</p>`;
      }
    };

    setTimeout(waitForAuth, 5000);
  });
});
