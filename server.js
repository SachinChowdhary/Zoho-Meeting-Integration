import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, "public")));

let access_token = "";
let refresh_token = "";
let zsoid = "";
let token_expiry = null;

//  Format startTime as "Oct 29, 2025 07:00 PM"
function getZohoFormattedStartTime(offsetMinutes = 10) {
    const start = new Date(Date.now() + offsetMinutes * 60 * 1000);
    const options = {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    };
    const formatted = start.toLocaleString("en-US", options);
    return formatted.replace(",", "").replace(" at", "");
}

//  Step 1: Redirect to Zoho for consent
app.get("/auth", (req, res) => {
  const authUrl = `${process.env.ZOHO_AUTH_URL}?scope=ZohoMeeting.manageOrg.READ,ZohoMeeting.meeting.ALL&client_id=${process.env.CLIENT_ID}&response_type=code&access_type=offline&redirect_uri=${process.env.REDIRECT_URI}&prompt=consent&state=xyz123`;
  console.log("Redirecting to:", authUrl);
  res.redirect(authUrl);
});

//  Step 2: Handle OAuth callback
app.get("/oauth/callback", async (req, res) => {
  const code = req.query.code;
  if (!code) return res.status(400).send("Authorization code not found");
  try {
    const tokenRes = await axios.post(process.env.ZOHO_TOKEN_URL, null, {
      params: {
        code,
        client_id: process.env.CLIENT_ID,
        client_secret: process.env.CLIENT_SECRET,
        redirect_uri: process.env.REDIRECT_URI,
        grant_type: "authorization_code",
      },
    });
    access_token = tokenRes.data.access_token;
    refresh_token = tokenRes.data.refresh_token;
    token_expiry = Date.now() + tokenRes.data.expires_in * 1000;
    const userRes = await axios.get("https://meeting.zoho.in/api/v2/user.json", {
      headers: {
        Authorization: `Zoho-oauthtoken ${access_token}`,
      },
    });
    zsoid = userRes.data.userDetails.zsoid;
    console.log("Authorized. ZSOID:", zsoid);
    res.send("<script>window.close();</script>");
  } catch (err) {
    console.error("OAuth error:", err.response?.data || err.message);
    res.status(500).send("OAuth failed");
  }
});

//  Step 3: Refresh token if expired
async function refreshAccessToken() {
  if (!refresh_token) throw new Error("No refresh token available");

  try {
    const res = await axios.post(process.env.ZOHO_TOKEN_URL, null, {
      params: {
        refresh_token,
        client_id: process.env.CLIENT_ID,
        client_secret: process.env.CLIENT_SECRET,
        grant_type: "refresh_token",
      },
    });

    access_token = res.data.access_token;
    token_expiry = Date.now() + res.data.expires_in * 1000;
    console.log("Token refreshed");
  } catch (err) {
    throw new Error("Token refresh failed");
  }
}

//  Step 4: Create Meeting
app.post("/create-meeting", async (req, res) => {
  try {
    if (!access_token || !zsoid) {
      return res.status(401).json({ error: "Please authorize via Zoho first" });
    }

    if (Date.now() >= token_expiry) {
      await refreshAccessToken();
    }
    const meetingData = {
      session: {
        topic: "Monthly Marketing Meeting",
        agenda: "Points to get noted during meeting.",
        presenter: 60049031904, //  must be a valid Zoho user ID
        startTime: "Oct 30, 2025 07:00 PM",
        duration: 3600000,
        timezone: "Asia/Calcutta",
        participants: [
          {
            email: "dummy@email.com",
          },
        ],
      },
    };
    const response = await axios.post(
      `https://meeting.zoho.in/api/v2/${zsoid}/sessions.json`,
      meetingData,
      {
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          Authorization: `Zoho-oauthtoken ${access_token}`,
        },
      }
    );

    res.json({
      message: "Meeting created successfully",
      joinLink: response.data.session.joinLink,
      startLink: response.data.session.startLink,
    });
  } catch (error) {
    console.error("Meeting error:", error.response?.data || error.message);
    res.status(500).json({
      error: error.response?.data?.message || "Failed to create meeting",
    });
  }
});
app.listen(process.env.PORT, () =>
  console.log(`Server running on http://localhost:${process.env.PORT}`)
);
