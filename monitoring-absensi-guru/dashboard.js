
// ==========================================
// MONITORING ABSENSI GURU - VERSION 2.0
// SMK Persiapan Padang Tualang
// Developer: Irvan Elfian, S.Pd.
// ==========================================

// Dashboard publik hanya membaca VIEW Supabase.
const CONFIG = window.ABSENSI_PUBLIC_CONFIG || {};
const $ = id => document.getElementById(id);

let rowsCache = [];
let loading = false;
let refreshTimer = null;

// Zona waktu Indonesia.
function today() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type => parts.find(p => p.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateText(date) {
  return new Date(date + "T00:00:00+07:00").toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta"
  });
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function setMessage(message, error = false) {
  const element = $("message");
  element.textContent = message;
  element.className = error ? "notice error" : "notice";
}

function setConnection(online, message) {
  $("connectionText").textContent = message;

  const connection = $("onlineDot").parentElement;
  connection.classList.toggle("online", online);
}

// Waktu pembaruan terakhir.
function updateLastUpdated() {
  $("lastUpdated").textContent =
    "Diperbarui " + new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "Asia/Jakarta"
    });
}

// ==========================================
// MEMUAT DATA SUPABASE
// ==========================================

async function loadDashboard() {
  if (loading) return;

  loading = true;

  const refreshButton = $("refreshBtn");
  const originalButtonText = refreshButton.textContent;

  refreshButton.disabled = true;
  refreshButton.textContent = "Memuat...";

  const url = (CONFIG.supabaseUrl || "").replace(/\/$/, "");
  const key = CONFIG.anonKey || "";

  try {
    if (!url || !key) {
      throw new Error("Konfigurasi Supabase belum tersedia.");
    }

    const date = $("dateFilter").value || today();

    $("dateLabel").textContent = dateText(date);
    setConnection(false, "Mengambil data...");

    const endpoint =
      `${url}/rest/v1/public_daily_attendance` +
      `?select=teacher_id,teacher_name,attendance_date,check_in_time,status` +
      `&attendance_date=eq.${encodeURIComponent(date)}` +
      `&order=teacher_name.asc`;

    const response = await fetch(endpoint, {
      method: "GET",
      cache: "no-store",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key
      }
    });

    if (!response.ok) {
      throw new Error(`Gagal mengambil data. HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Format data dari server tidak valid.");
    }

    rowsCache = data;

    renderRows();

    setConnection(true, "Online");
    updateLastUpdated();

    setMessage(
      `Data kehadiran ${dateText(date)} berhasil diperbarui.`
    );

  } catch (error) {
    console.error("Dashboard error:", error);

    setConnection(false, "Koneksi bermasalah");

    setMessage(
      error.message + " Data terakhir yang berhasil dimuat tetap ditampilkan.",
      true
    );

  } finally {
    loading = false;
    refreshButton.disabled = false;
    refreshButton.textContent = originalButtonText;
  }
}

// ==========================================
// MENAMPILKAN DATA DAN STATISTIK
// ==========================================

function renderRows() {
  const search = $("searchInput").value
    .trim()
    .toLocaleLowerCase("id-ID");

  // Statistik dihitung dari seluruh data,
  // tidak terpengaruh pencarian nama.
  const total = rowsCache.length;

  const present = rowsCache.filter(r => !!r.check_in_time);
  const absent = rowsCache.filter(r => !r.check_in_time);

  const late = present.filter(r => r.status === "Terlambat");

  const onTime = present.length - late.length;

  $("totalTeachers").textContent = total;
  $("presentCount").textContent = present.length;
  $("absentCount").textContent = absent.length;

  $("presentPercent").textContent =
    (total ? Math.round(present.length / total * 100) : 0) + "%";

  // Pencarian nama guru.
  const filteredRows = rowsCache.filter(r =>
    (r.teacher_name || "")
      .toLocaleLowerCase("id-ID")
      .includes(search)
  );

  $("teacherRows").innerHTML = filteredRows.map(r => {
    const arrived = !!r.check_in_time;
    const isLate = arrived && r.status === "Terlambat";

    const cls = !arrived
      ? "status-absent"
      : isLate
        ? "status-late"
        : "status-present";

    const label = !arrived
      ? "Belum hadir"
      : isLate
        ? "Terlambat"
        : "Tepat waktu";

    const time = arrived
      ? new Date(r.check_in_time).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta"
        })
      : "—";

    return `
      <tr>
        <td>${safe(r.teacher_name)}</td>
        <td>
          <span class="status-pill ${cls}">${label}</span>
        </td>
        <td>${time}</td>
      </tr>
    `;
  }).join("") || `
    <tr>
      <td colspan="3" class="empty">
        ${search
          ? "Nama guru tidak ditemukan."
          : "Belum ada data guru pada tanggal ini."}
      </td>
    </tr>
  `;

  // Informasi tambahan di console untuk pemeriksaan.
  console.info("Statistik kehadiran:", {
    total,
    hadir: present.length,
    tepatWaktu: onTime,
    terlambat: late.length,
    belumHadir: absent.length
  });
}

// ==========================================
// EVENT LISTENER
// ==========================================

// Tombol refresh manual.
$("refreshBtn").addEventListener("click", loadDashboard);

// Pencarian nama.
$("searchInput").addEventListener("input", renderRows);

// Pilih tanggal untuk melihat riwayat.
$("dateFilter").addEventListener("change", loadDashboard);

// Tanggal awal otomatis hari ini.
$("dateFilter").value = today();
$("dateFilter").disabled = false;

// ==========================================
// REFRESH OTOMATIS
// ==========================================

// Jalankan pertama kali.
loadDashboard();

// Perbarui setiap 30 detik.
refreshTimer = setInterval(() => {
  if (document.visibilityState === "visible") {
    loadDashboard();
  }
}, 30000);

// Saat pengguna kembali membuka tab.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    loadDashboard();
  }
});

// Bersihkan timer ketika halaman ditinggalkan.
window.addEventListener("pagehide", () => {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
});

