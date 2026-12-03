
import { createClient } from "@supabase/supabase-js";
import { ESPLoader, Transport } from "esptool-js";

// =====================================
// ESPDIY CONFIG
// =====================================

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || "";
const BUCKET = "firmware";

const content = document.getElementById("content");

let supabase = null;
let currentUser = null;
let isAdmin = false;
let currentResource = null;
let cachedResources = [];
let editingId = null;

// =====================================
// SUPABASE
// =====================================

if (SUPABASE_URL && SUPABASE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
} else {
  console.error("ESPDIY: Chưa cấu hình Supabase.");
}

// =====================================
// COMMON FUNCTIONS
// =====================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showMessage(message) {
  alert(message);
}

function setStatus(id, message, type = "") {
  const element = document.getElementById(id);
  if (!element) return;

  element.textContent = message;
  element.className = `status ${type}`;
}

function safeUrl(value) {
  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getFiles(item) {
  return Array.isArray(item?.files) ? item.files : [];
}

// =====================================
// GOOGLE DRIVE MEDIA
// =====================================

// Lấy mã tệp từ link Google Drive
function getDriveFileId(value) {
  try {
    const safe = safeUrl(value);
    if (!safe) return "";

    const url = new URL(safe);

    if (url.hostname !== "drive.google.com") {
      return "";
    }

    const pathMatch = url.pathname.match(/\/file\/d\/([^/]+)/);

    const id =
      pathMatch?.[1] ||
      url.searchParams.get("id") ||
      "";

    return /^[a-zA-Z0-9_-]+$/.test(id) ? id : "";

  } catch {
    return "";
  }
}

// Tạo link nhúng video Google Drive
function getDriveVideoUrl(value) {
  const id = getDriveFileId(value);

  if (!id) return "";

  return `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`;
}

// Tạo link hiển thị ảnh Google Drive
function getDriveImageUrl(value) {
  const id = getDriveFileId(value);

  if (!id) return value;

  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600`;
}

// Link ảnh dự phòng
function getDriveImageFallback(value) {
  const id = getDriveFileId(value);

  if (!id) return "";

  return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`;
}

// =====================================
// NAVIGATION
// =====================================

document.getElementById("homeBtn")
  ?.addEventListener("click", showHome);

document.getElementById("firmwareBtn")
  ?.addEventListener("click", () => showList("firmware"));

document.getElementById("applicationsBtn")
  ?.addEventListener("click", () => showList("application"));

document.getElementById("adminBtn")
  ?.addEventListener("click", showAdmin);

// =====================================
// HOME
// =====================================

function showHome() {
  currentResource = null;

  content.innerHTML = `
    <section class="hero-content">
      <h2>Chào mừng đến với ESPDIY</h2>

      <p class="muted">
        Kho Firmware và Applications dành cho hệ sinh thái ESP.
      </p>

      <div class="home-actions">
        <button id="openFirmware">Khám phá Firmware</button>
        <button id="openApps">Khám phá Applications</button>
      </div>
    </section>

    <section class="detail-box">
      <h3>Thiết bị hỗ trợ</h3>
      <p>
        ESP32-C3 · ESP8266 · ESP32 DevKit V1 · ESP32-S3
      </p>
    </section>
  `;

  document.getElementById("openFirmware")
    ?.addEventListener("click", () => showList("firmware"));

  document.getElementById("openApps")
    ?.addEventListener("click", () => showList("application"));
}

// =====================================
// RESOURCE LIST
// =====================================

async function showList(kind) {
  currentResource = null;

  const title = kind === "firmware"
    ? "ESP Firmware"
    : "Applications";

  content.innerHTML = `
    <section class="resource-section">
      <h2>${title}</h2>

      <div class="toolbar">
        <input
          id="resourceSearch"
          type="search"
          placeholder="Tìm kiếm..."
        >

        <select id="boardFilter">
          <option value="">Tất cả thiết bị</option>
          <option>ESP32 DevKit V1</option>
          <option>ESP32-C3</option>
          <option>ESP32-S3</option>
          <option>ESP8266</option>
          <option>Windows</option>
          <option>Android</option>
          <option>Linux</option>
          <option>Khác</option>
        </select>
      </div>

      <div id="resourceList" class="resource-grid">
        <p class="muted">Đang tải...</p>
      </div>
    </section>
  `;

  if (!supabase) {
    document.getElementById("resourceList").textContent =
      "Chưa cấu hình Supabase.";
    return;
  }

  const { data, error } = await supabase
    .from("resources")
    .select("*")
    .eq("kind", kind)
    .eq("published", true)
    .order("created_at", { ascending: false });

  const list = document.getElementById("resourceList");

  if (error) {
    list.textContent = "Lỗi tải dữ liệu: " + error.message;
    return;
  }

  cachedResources = data || [];

  renderResourceCards(kind);

  document.getElementById("resourceSearch")
    ?.addEventListener("input", () => renderResourceCards(kind));

  document.getElementById("boardFilter")
    ?.addEventListener("change", () => renderResourceCards(kind));
}

// =====================================
// RESOURCE CARDS
// =====================================

function renderResourceCards(kind) {
  const list = document.getElementById("resourceList");

  if (!list) return;

  const search = (
    document.getElementById("resourceSearch")?.value || ""
  ).toLowerCase().trim();

  const board = document.getElementById("boardFilter")?.value || "";

  const filtered = cachedResources.filter(item => {
    const text = [
      item.title,
      item.version,
      item.board
    ].join(" ").toLowerCase();

    return (!search || text.includes(search))
      && (!board || item.board === board);
  });

  if (!filtered.length) {
    list.innerHTML = `
      <p class="empty-state">
        Không tìm thấy nội dung phù hợp.
      </p>
    `;
    return;
  }

  list.innerHTML = filtered.map(item => `
    <article class="firmware-card">
      <p class="card-kind">
        ${kind === "firmware" ? "FIRMWARE" : "APPLICATION"}
      </p>

      <h3>${escapeHTML(item.title)}</h3>

      <p>Phiên bản: ${escapeHTML(item.version || "Chưa ghi")}</p>

      <p>Bo mạch: ${escapeHTML(item.board || "Chưa ghi")}</p>

      <button data-id="${escapeHTML(item.id)}">
        Xem chi tiết
      </button>
    </article>
  `).join("");

  list.querySelectorAll("button[data-id]").forEach(button => {
    button.addEventListener("click", () => {
      const item = filtered.find(
        resource => String(resource.id) === button.dataset.id
      );

      if (item) showDetail(item);
    });
  });
}

// =====================================
// RESOURCE DETAIL
// =====================================

function showDetail(item) {
  currentResource = item;

  const files = getFiles(item);

  const images = Array.isArray(item.wiring_images)
    ? item.wiring_images
    : [];

  const video = safeUrl(item.intro_video_url || "");

  // Nếu là Google Drive thì dùng iframe.
  // Nếu là link video trực tiếp thì dùng video.
  const driveVideo = getDriveVideoUrl(video);

  const videoHTML = video
    ? driveVideo
      ? `
        <div class="media-frame">
          <iframe
            src="${escapeHTML(driveVideo)}"
            title="Video giới thiệu ESPDIY"
            width="100%"
            height="360"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
            loading="lazy"
            style="
              width:100%;
              max-width:100%;
              border:0;
              display:block;
            "
          ></iframe>
        </div>
      `
      : `
        <div class="media-frame">
          <video
            controls
            preload="metadata"
            src="${escapeHTML(video)}"
            style="width:100%; max-width:100%; display:block;"
          ></video>
        </div>
      `
    : "<p class='muted'>Chưa có video.</p>";

  content.innerHTML = `
    <section class="detail-page">

      <button id="backButton">← Quay lại</button>

      <h2>${escapeHTML(item.title)}</h2>

      <p class="muted">
        Phiên bản: ${escapeHTML(item.version || "Chưa ghi")}
        · Bo mạch: ${escapeHTML(item.board || "Chưa ghi")}
      </p>

      <section class="detail-box">
        <h3>Tải xuống</h3>

        <div class="download-list">
          ${
            files.length
              ? files.map(file => {
                  const url = safeUrl(file.url || "");

                  if (!url) return "";

                  return `
                    <a
                      href="${escapeHTML(url)}"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      ${escapeHTML(file.name || "Tải tệp")}
                    </a>
                  `;
                }).join("")
              : "<p class='muted'>Chưa có tệp.</p>"
          }
        </div>
      </section>

      ${
        item.kind === "firmware"
          ? `
            <section class="flash-section">

              <h3>Nạp Firmware</h3>

              <p class="muted">
                Sử dụng Chrome hoặc Edge có hỗ trợ Web Serial.
              </p>

              <label>Chọn file BIN</label>

              <select id="flashFileSelect" class="field">
                ${files.map((file, index) => `
                  <option value="${index}">
                    ${escapeHTML(file.name || `Firmware ${index + 1}`)}
                  </option>
                `).join("")}
              </select>

              <label>Địa chỉ ghi (hex)</label>

              <input
                id="flashAddress"
                class="field"
                value="${
                  /ESP8266/i.test(item.board || "")
                    ? "0x00000"
                    : "0x10000"
                }"
              >

              <p class="muted">
                Địa chỉ ghi phải phù hợp với cấu trúc firmware
                và phân vùng của bo mạch.
              </p>

              <button id="flashButton" ${files.length ? "" : "disabled"}>
                KẾT NỐI VÀ NẠP
              </button>

              <p id="flashStatus" class="status">
                Chưa kết nối bo mạch.
              </p>

              <pre id="flashLog"></pre>

            </section>
          `
          : ""
      }

      <h2>Mô tả</h2>

      <section class="detail-box">
        <h3>1. Video giới thiệu</h3>

        ${videoHTML}
      </section>

      <section class="detail-box">
        <h3>2. Sơ đồ đấu dây</h3>

        ${
          images.length
            ? images.map(url => {
                const valid = safeUrl(url);

                if (!valid) return "";

                const imageUrl = getDriveImageUrl(valid);
                const fallbackUrl = getDriveImageFallback(valid);

                return `
                  <div class="media-frame">
                    <img
                      src="${escapeHTML(imageUrl)}"
                      alt="Sơ đồ đấu dây"
                      loading="lazy"
                      style="
                        width:100%;
                        max-width:100%;
                        height:auto;
                        display:block;
                        object-fit:contain;
                      "
                      ${
                        fallbackUrl
                          ? `data-drive-fallback="${escapeHTML(fallbackUrl)}"`
                          : ""
                      }
                    >
                  </div>
                `;
              }).join("")
            : "<p class='muted'>Chưa có sơ đồ.</p>"
        }
      </section>

      <section class="detail-box">
        <h3>3. Hướng dẫn sử dụng</h3>

        <div class="usage-content">${escapeHTML(
          item.usage_instructions || "Chưa có hướng dẫn."
        )}</div>
      </section>

      ${
        isAdmin
          ? `
            <section class="admin-edit">
              <button id="editButton">Sửa nội dung</button>
            </section>
          `
          : ""
      }

    </section>
  `;

  // Ảnh Google Drive: nếu thumbnail lỗi thì thử URL dự phòng.
  content.querySelectorAll("img[data-drive-fallback]").forEach(img => {
    img.addEventListener("error", () => {
      const fallback = img.dataset.driveFallback;

      if (fallback && img.src !== fallback) {
        img.src = fallback;
      }
    }, { once: true });
  });

  document.getElementById("backButton")
    ?.addEventListener("click", () => showList(item.kind));

  document.getElementById("editButton")
    ?.addEventListener("click", () => showResourceForm(item));

  document.getElementById("flashButton")
    ?.addEventListener("click", flashFirmware);
}

// =====================================
// FLASH FIRMWARE
// =====================================
async function flashFirmware() {
  const button = document.getElementById("flashButton");
  const log = document.getElementById("flashLog");

  if (!button || !log || !currentResource || button.disabled) return;

  const files = getFiles(currentResource);
  const index = Number(
    document.getElementById("flashFileSelect")?.value ?? 0
  );

  const file = files[index];
  const board = currentResource.board || "";
  const addressText =
    document.getElementById("flashAddress")?.value.trim() || "";

  const address = Number.parseInt(addressText, 16);

  // Mã chip theo loại bo mạch người đăng đã chọn.
  // Đây là mã hiển thị/tham chiếu, không phải địa chỉ ghi.
  const chipCodes = [
    { pattern: /ESP8266/i, name: "ESP8266", id: null },
    { pattern: /ESP32-C3/i, name: "ESP32-C3", id: "0x0005" },
    { pattern: /ESP32-S3/i, name: "ESP32-S3", id: "0x0009" },
    { pattern: /ESP32-S2/i, name: "ESP32-S2", id: "0x0002" },
    { pattern: /ESP32-C2/i, name: "ESP32-C2", id: "0x000C" },
    { pattern: /ESP32-C6/i, name: "ESP32-C6", id: "0x000D" },
    { pattern: /ESP32-H2/i, name: "ESP32-H2", id: "0x0010" },
    { pattern: /ESP32 DevKit V1|ESP32$/i, name: "ESP32", id: "0x0000" }
  ];

  const selectedChip = chipCodes.find(item =>
    item.pattern.test(board)
  );

  if (!selectedChip) {
    setStatus(
      "flashStatus",
      "Loại bo mạch chưa được hỗ trợ.",
      "error"
    );
    return;
  }

  const is8266 = selectedChip.name === "ESP8266";

  // Địa chỉ ứng dụng cho file .ino.bin Arduino.
  const expectedAddress = is8266 ? 0x00000 : 0x10000;

  if (!("serial" in navigator)) {
    setStatus(
      "flashStatus",
      "Hãy sử dụng Chrome hoặc Edge hỗ trợ Web Serial.",
      "error"
    );
    return;
  }

  if (
    !file?.url ||
    !Number.isSafeInteger(address) ||
    address < 0 ||
    !/^0x[0-9a-f]+$/i.test(addressText)
  ) {
    setStatus(
      "flashStatus",
      "File hoặc địa chỉ ghi không hợp lệ.",
      "error"
    );
    return;
  }

  if (address !== expectedAddress) {
    setStatus(
      "flashStatus",
      `Địa chỉ mặc định cho ${selectedChip.name} là 0x${expectedAddress.toString(16).toUpperCase()}.`,
      "error"
    );
    return;
  }

  button.disabled = true;
  log.textContent = "";

  let transport = null;
  let writeCompleted = false;

  try {
    // 1. TẢI FIRMWARE
    setStatus("flashStatus", "Đang tải firmware...");

    const url = safeUrl(file.url);
    if (!url) throw new Error("Đường dẫn firmware không hợp lệ.");

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Không tải được firmware: HTTP ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.length === 0) {
      throw new Error("File BIN rỗng.");
    }

    // Kiểm tra header ảnh firmware.
    if (bytes[0] !== 0xE9) {
      throw new Error(
        "Header BIN không hợp lệ. Byte đầu: 0x" +
        bytes[0].toString(16).padStart(2, "0").toUpperCase()
      );
    }

    // Chuyển sang binary string cho esptool-js 0.5.7.
    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(
        ...bytes.subarray(i, i + chunkSize)
      );
    }

    log.textContent += `Bo mạch đã chọn: ${selectedChip.name}\n`;
    log.textContent += `Chip ID: ${selectedChip.id || "Không áp dụng"}\n`;
    log.textContent += `Tên file: ${file.name || "Firmware"}\n`;
    log.textContent += `Dung lượng: ${bytes.length} bytes\n`;
    log.textContent += `Địa chỉ ghi: 0x${address.toString(16).toUpperCase()}\n`;
    log.textContent += `Header: ${
      Array.from(bytes.slice(0, 8))
        .map(value => value.toString(16).padStart(2, "0"))
        .join(" ")
    }\n\n`;

    // 2. KẾT NỐI USB
    setStatus("flashStatus", "Hãy chọn cổng USB của ESP.");

    const port = await navigator.serial.requestPort();
    transport = new Transport(port);

    const terminal = {
      clean() {},
      writeLine(value) {
        log.textContent += value + "\n";
      },
      write(value) {
        if (value) log.textContent += value;
      }
    };

    // 3. KHỞI TẠO ESPLoader
    const loader = new ESPLoader({
      transport,
      baudrate: 115200,
      terminal
    });

    // Thư viện cần đọc chip thực tế để chọn giao thức
    // và stub phù hợp. Việc chọn bo mạch trên ESPDIY
    // vẫn do người đăng quyết định.
    const actualChip = await loader.main();

    log.textContent += `Chip giao tiếp: ${actualChip}\n`;

    // 4. GHI FIRMWARE
    setStatus(
      "flashStatus",
      "Đã kết nối. Đang ghi firmware..."
    );

    await loader.writeFlash({
      fileArray: [{
        data: binary,
        address: address
      }],

      flashSize: "keep",
      eraseAll: false,
      compress: true,

      // esptool-js 0.5.7:
      // progress callback = (fileIndex, written, total)
      reportProgress: (_fileIndex, written, total) => {
        const percent = total > 0
          ? Math.min(100, Math.round(written / total * 100))
          : 0;

        setStatus(
          "flashStatus",
          `Đang ghi firmware: ${percent}%`
        );
      }
    });

    writeCompleted = true;
    log.textContent += "\nGhi firmware hoàn tất.\n";

    // 5. RESET ESP
    setStatus("flashStatus", "Đang khởi động lại ESP...");

    await loader.after("hard_reset");

    log.textContent += "Đã gửi lệnh hard reset.\n";

    // 6. ĐÓNG USB
    await transport.disconnect();
    transport = null;

    setStatus(
      "flashStatus",
      "Ghi firmware hoàn tất. Đã gửi lệnh khởi động lại.",
      "success"
    );

  } catch (error) {
    console.error("ESPDIY flash error:", error);

    const message = error?.message || String(error);

    setStatus(
      "flashStatus",
      writeCompleted
        ? "Đã ghi xong nhưng có lỗi khi khởi động lại: " + message
        : "Nạp firmware thất bại: " + message,
      "error"
    );

    log.textContent += "\nLỖI: " + (error.stack || message);

  } finally {
    if (transport) {
      try {
        await transport.disconnect();
      } catch (error) {
        console.warn("Lỗi đóng USB:", error);
      }
    }

    button.disabled = false;
  }
}
// =====================================
// ADMIN LOGIN
// =====================================

function showAdmin() {
  if (isAdmin) {
    showAdminPanel();
    return;
  }

  if (!supabase) {
    content.innerHTML = `
      <section class="admin-login">
        <h2>Quản trị ESPDIY</h2>
        <p class="status error">
          Chưa cấu hình Supabase.
        </p>
      </section>
    `;
    return;
  }

  content.innerHTML = `
    <section class="admin-login">
      <h2>Đăng nhập quản trị</h2>

      <form id="loginForm">

        <label>Email</label>

        <input
          id="adminEmail"
          type="email"
          required
          autocomplete="username"
          value="${escapeHTML(ADMIN_EMAIL)}"
        >

        <label>Mật khẩu</label>

        <input
          id="adminPassword"
          type="password"
          required
          autocomplete="current-password"
        >

        <button type="submit">Đăng nhập</button>

      </form>

      <p id="loginStatus" class="status"></p>
    </section>
  `;

  document.getElementById("loginForm")
    ?.addEventListener("submit", loginAdmin);
}

// =====================================
// ADMIN LOGIN PROCESS
// =====================================

async function loginAdmin(event) {
  event.preventDefault();

  if (!supabase) return;

  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value;

  setStatus("loginStatus", "Đang kiểm tra tài khoản...");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    setStatus("loginStatus", error.message, "error");
    return;
  }

  currentUser = data.user;

  const { data: admin, error: adminError } = await supabase
    .from("espdiy_admins")
    .select("user_id")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (adminError || !admin) {
    await supabase.auth.signOut();

    currentUser = null;
    isAdmin = false;

    setStatus(
      "loginStatus",
      "Tài khoản chưa được cấp quyền Admin.",
      "error"
    );

    return;
  }

  isAdmin = true;

  showAdminPanel();
}

// =====================================
// ADMIN PANEL
// =====================================

function showAdminPanel() {
  if (!isAdmin || !currentUser) {
    showAdmin();
    return;
  }

  content.innerHTML = `
    <section class="admin-panel">

      <h2>ESPDIY Admin Panel</h2>

      <p class="muted">
        Đăng nhập: ${escapeHTML(currentUser.email || "")}
      </p>

      <div class="admin-toolbar">

        <button id="addFirmware">
          + Firmware
        </button>

        <button id="addApplication">
          + Application
        </button>

        <button id="refreshAdmin" class="secondary-btn">
          Làm mới
        </button>

        <button id="logoutButton" class="secondary-btn">
          Đăng xuất
        </button>

      </d

iv>

      <div id="adminResources">
        <p class="muted">Đang tải...</p>
      </div>

    </section>
  `;

  document.getElementById("addFirmware")
    ?.addEventListener("click", () =>
      showResourceForm(null, "firmware")
    );

  document.getElementById("addApplication")
    ?.addEventListener("click", () =>
      showResourceForm(null, "application")
    );

  document.getElementById("refreshAdmin")
    ?.addEventListener("click", loadAdminResources);

  document.getElementById("logoutButton")
    ?.addEventListener("click", logoutAdmin);

  loadAdminResources();
}

// =====================================
// LOAD ADMIN RESOURCES
// =====================================

async function loadAdminResources() {
  const holder = document.getElementById("adminResources");

  if (!holder || !isAdmin) return;

  const { data, error } = await supabase
    .from("resources")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    holder.textContent = error.message;
    return;
  }

  const rows = data || [];

  if (!rows.length) {
    holder.innerHTML = `
      <p class="empty-state">
        Chưa có tài nguyên nào.
      </p>
    `;
    return;
  }

  holder.innerHTML = `
    <div class="admin-table-wrap">

      <table class="admin-table">

        <thead>
          <tr>
            <th>Tên</th>
            <th>Loại</th>
            <th>Bo mạch</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>

        <tbody>
          ${rows.map(item => `
            <tr>

              <td>${escapeHTML(item.title)}</td>

              <td>${escapeHTML(item.kind)}</td>

              <td>${escapeHTML(item.board || "")}</td>

              <td>
                ${item.published ? "Đã đăng" : "Bản nháp"}
              </td>

              <td>

                <button
                  class="secondary-btn"
                  data-edit="${escapeHTML(item.id)}"
                >
                  Sửa
                </button>

                <button
                  class="danger-btn"
                  data-delete="${escapeHTML(item.id)}"
                >
                  Xóa
                </button>

              </td>

            </tr>
          `).join("")}
        </tbody>

      </table>

    </div>
  `;

  holder.querySelectorAll("[data-edit]").forEach(button => {
    button.addEventListener("click", () => {
      const item = rows.find(
        row => String(row.id) === button.dataset.edit
      );

      if (item) showResourceForm(item);
    });
  });

  holder.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      const item = rows.find(
        row => String(row.id) === button.dataset.delete
      );

      if (item) deleteResource(item);
    });
  });
}

// =====================================
// ADD / EDIT RESOURCE FORM
// =====================================

function showResourceForm(item = null, forcedKind = "firmware") {
  if (!isAdmin) {
    showMessage("Bạn không có quyền quản trị.");
    return;
  }

  editingId = item?.id || null;

  const kind = item?.kind || forcedKind;
  const files = getFiles(item);

  const imageText = Array.isArray(item?.wiring_images)
    ? item.wiring_images.join("\n")
    : "";

  content.innerHTML = `
    <section class="admin-panel">

      <button id="formBack" class="secondary-btn">
        ← Quay lại
      </button>

      <h2>
        ${item ? "Sửa tài nguyên" : "Thêm tài nguyên"}
      </h2>

      <form id="resourceForm" class="admin-form">

        <input
          type="hidden"
          id="resourceKind"
          value="${escapeHTML(kind)}"
        >

        <label>Tên tài nguyên *</label>

        <input
          id="resourceTitle"
          required
          maxlength="140"
          value="${escapeHTML(item?.title || "")}"
        >

        <label>Phiên bản</label>

        <input
          id="resourceVersion"
          value="${escapeHTML(item?.version || "")}"
        >

        <label>Bo mạch / nền tảng</label>

        <select id="resourceBoard">

          ${[
            "ESP32 DevKit V1",
            "ESP32-C3",
            "ESP32-S3",
            "ESP8266",
            "Windows",
            "Android",
            "Linux",
            "Khác"
          ].map(board => `
            <option
              ${item?.board === board ? "selected" : ""}
            >
              ${board}
            </option>
          `).join("")}

        </select>

        <label>
          File ${kind === "firmware" ? "BIN" : "đính kèm"}
        </label>

        <input
          id="resourceFile"
          type="file"
          ${kind === "firmware" ? 'accept=".bin"' : ""}
          ${item ? "" : "required"}
        >

        ${
          files.length
            ? `
              <p class="muted">
                File hiện tại:
                ${escapeHTML(files.map(f => f.name).join(", "))}
              </p>
            `
            : ""
        }

        <label>URL video giới thiệu</label>

        <input
          id="introVideo"
          type="url"
          value="${escapeHTML(item?.intro_video_url || "")}"
          placeholder="https://drive.google.com/file/d/..."
        >

        <label>
          URL ảnh sơ đồ đấu dây (mỗi dòng một URL)
        </label>

        <textarea
          id="wiringImages"
          placeholder="https://drive.google.com/file/d/..."
        >${escapeHTML(imageText)}</textarea>

        <label>Hướng dẫn sử dụng *</label>

        <textarea id="usageInstructions" required>${escapeHTML(
          item?.usage_instructions || ""
        )}</textarea>

        <label>
          <input
            id="resourcePublished"
            type="checkbox"
            ${item?.published ? "checked" : ""}
          >
          Đăng công khai
        </label>

        <div class="form-actions">

          <button id="saveResource" type="submit">
            ${item ? "Lưu thay đổi" : "Tải lên"}
          </button>

          <button
            id="cancelForm"
            type="button"
            class="secondary-btn"
          >
            Hủy
          </button>

        </div>

        <p id="uploadStatus" class="status"></p>

      </form>

    </section>
  `;

  document.getElementById("formBack")
    ?.addEventListener("click", showAdminPanel);

  document.getElementById("cancelForm")
    ?.addEventListener("click", showAdminPanel);

  document.getElementById("resourceForm")
    ?.addEventListener("submit", saveResource);
}

// =====================================
// SAVE RESOURCE
// =====================================

async function saveResource(event) {
  event.preventDefault();

  if (!supabase || !isAdmin || !currentUser) {
    setStatus(
      "uploadStatus",
      "Phiên Admin không hợp lệ.",
      "error"
    );
    return;
  }

  const kind = document.getElementById("resourceKind").value;

  const title = document.getElementById("resourceTitle")
    .value.trim();

  const version = document.getElementById("resourceVersion")
    .value.trim();

  const board = document.getElementById("resourceBoard").value;

  const selectedFile =
    document.getElementById("resourceFile").files[0];

  if (!title) {
    setStatus("uploadStatus", "Hãy nhập tên tài nguyên.", "error");
    return;
  }

  if (
    kind === "firmware" &&
    selectedFile &&
    !selectedFile.name.toLowerCase().endsWith(".bin")
  ) {
    setStatus(
      "uploadStatus",
      "Firmware phải có đuôi .bin.",
      "error"
    );
    return;
  }

  const videoRaw = document.getElementById("introVideo")
    .value.trim();

  const video = videoRaw ? safeUrl(videoRaw) : "";

  if (videoRaw && !video) {
    setStatus(
      "uploadStatus",
      "URL video không hợp lệ.",
      "error"
    );
    return;
  }

  const images = document.getElementById("wiringImages")
    .value.split(/\r?\n/)
    .map(value => value.trim())
    .filter(Boolean);

  if (images.some(url => !safeUrl(url))) {
    setStatus(
      "uploadStatus",
      "Có URL ảnh không hợp lệ.",
      "error"
    );
    return;
  }

  const instructions =
    document.getElementById("usageInstructions")
      .value.trim();

  if (!instructions) {
    setStatus(
      "uploadStatus",
      "Hãy nhập hướng dẫn sử dụng.",
      "error"
    );
    return;
  }

  const button = document.getElementById("saveResource");
  button.disabled = true;

  let oldItem = null;
  let uploadedPath = null;

  try {
    if (editingId) {
      const result = await supabase
        .from("resources")
        .select("*")
        .eq("id", editingId)
        .single();

      if (result.error) throw result.error;

      oldItem = result.data;
    }

    let files = getFiles(oldItem).slice();

    if (selectedFile) {
      setStatus(
        "uploadStatus",
        "Đang tải file lên Storage..."
      );

      const safeName = selectedFile.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      uploadedPath = `${kind}/${makeId()}-${safeName}`;

      const { error: uploadError } = await supabase
        .storage
        .from(BUCKET)
        .upload(uploadedPath, selectedFile, {
          contentType:
            selectedFile.type || "application/octet-stream",
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase
        .storage
        .from(BUCKET)
        .getPublicUrl(uploadedPath);

      files = [{
        name: selectedFile.name,
        url: publicData.publicUrl
      }];
    }

    setStatus(
      "uploadStatus",
      "Đang lưu dữ liệu..."
    );

    const record = {
      title,
      version,
      board,
      kind,

      published: document.getElementById(
        "resourcePublished"
      ).checked,

      files,

      intro_video_url: video || null,
      wiring_images: images,
      usage_instructions: instructions
    };

    let result;

    if (editingId) {
      result = await supabase
        .from("resources")
        .update(record)
        .eq("id", editingId);
    } else {
      result = await supabase
        .from("resources")
        .insert(record);
    }

    if (result.error) throw result.error;

    if (selectedFile && oldItem) {
      const oldPaths = getFiles(oldItem)
        .map(file => getStoragePath(file.url))
        .filter(Boolean);

      if (oldPaths.length) {
        const { error: removeError } = await supabase
          .storage
          .from(BUCKET)
          .remove(oldPaths);

        if (removeError) {
          console.warn(
            "Không xóa được file cũ:",
            removeError.message
          );
        }
      }
    }

    editingId = null;

    showAdminPanel();

    showMessage("Đã lưu tài nguyên thành công.");

  } catch (error) {
    console.error(error);

    if (uploadedPath) {
      await supabase.storage
        .from(BUCKET)
        .remove([uploadedPath]);
    }

    setStatus(
      "uploadStatus",
      "Lỗi: " + (error.message || error),
      "error"
    );

    button.disabled = false;
  }
}

// =====================================
// STORAGE PATH
// =====================================

function getStoragePath(url) {
  if (!url) return null;

  try {
    const parsed = new URL(url);

    const marker = `/storage/v1/object/public/${BUCKET}/`;

    const index = parsed.pathname.indexOf(marker);

    if (index < 0) return null;

    return decodeURIComponent(
      parsed.pathname.slice(index + marker.length)
    );

  } catch {
    return null;
  }
}

// =====================================
// DELETE RESOURCE
// =====================================

async function deleteResource(item) {
  if (!isAdmin) return;

  if (!confirm(`Bạn muốn xóa "${item.title}"?`)) {
    return;
  }

  const { error } = await supabase
    .from("resources")
    .delete()
    .eq("id", item.id);

  if (error) {
    showMessage("Xóa thất bại: " + error.message);
    return;
  }

  const paths = getFiles(item)
    .map(file => getStoragePath(file.url))
    .filter(Boolean);

  if (paths.length) {
    const { error: storageError } = await supabase
      .storage
      .from(BUCKET)
      .remove(paths);

    if (storageError) {
      console.warn(
        "Không xóa được file Storage:",
        storageError.message
      );
    }
  }

  showAdminPanel();

  showMessage("Đã xóa tài nguyên.");
}

// =====================================
// LOGOUT
// =====================================

async function logoutAdmin() {
  if (!supabase) return;

  await supabase.auth.signOut();

  currentUser = null;
  isAdmin = false;

  showHome();
}

// =====================================
// INITIALIZE
// =====================================

async function initialize() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();

    if (data.session?.user) {
      currentUser = data.session.user;

      const { data: admin, error } = await supabase
        .from("espdiy_admins")
        .select("user_id")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      isAdmin = !error && !!admin;

      if (!isAdmin) {
        currentUser = null;

        await supabase.auth.signOut();
      }
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        currentUser = null;
        isAdmin = false;
      }
    });
  }

  showHome();
}

// =====================================
// START ESPDIY
// =====================================

initialize();
