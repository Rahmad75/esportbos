// script.js - Hanya untuk UI Interactions di Landing Page

// Auto-fill referral code dari URL jika ada
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const refCode = urlParams.get('ref');
    const reason = urlParams.get('reason');

    const bannerEl = document.getElementById('loginReasonBanner');
    if (bannerEl && reason) {
        if (reason === 'admin_forbidden') {
            bannerEl.textContent = '🚫 Akses halaman Admin ditolak. Hanya 3 email Owner resmi yang diizinkan mengakses menu Admin.';
            bannerEl.style.display = 'block';
        } else if (reason === 'login_required') {
            bannerEl.textContent = '🔒 Silakan login terlebih dahulu menggunakan akun Owner resmi untuk mengakses halaman Admin.';
            bannerEl.style.display = 'block';
        }
    }

    if (refCode) {
        const refInput = document.getElementById('registerReferral');
        if (refInput) {
            refInput.value = refCode.trim();
        }
        if (typeof window.showRegister === 'function') {
            window.showRegister();
        }
    }
});

// Smooth scroll untuk navigasi
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({ behavior: 'smooth' });
        }
    });
});
