(function () {
  'use strict';

  var STORAGE_KEY = 'esportbos_lang';
  var SUPPORTED_LANGS = {
    id: { id: 'id', code: 'ID', flag: '🇮🇩', name: 'Indonesia', htmlLang: 'id', locale: 'id-ID' },
    en: { id: 'en', code: 'EN', flag: '🇺🇸', name: 'English', htmlLang: 'en', locale: 'en-US' },
    my: { id: 'my', code: 'MY', flag: '🇲🇾', name: 'Melayu', htmlLang: 'ms', locale: 'ms-MY' },
    in: { id: 'in', code: 'IN', flag: '🇮🇳', name: 'Hindi', htmlLang: 'hi', locale: 'hi-IN' },
    ph: { id: 'ph', code: 'PH', flag: '🇵🇭', name: 'Tagalog', htmlLang: 'tl', locale: 'tl-PH' },
    vn: { id: 'vn', code: 'VN', flag: '🇻🇳', name: 'Vietnam', htmlLang: 'vi', locale: 'vi-VN' }
  };
  var LANG_ORDER = ['id', 'en', 'my', 'in', 'ph', 'vn'];
  var LANG_COL = { id: 0, en: 1, my: 2, in: 3, ph: 4, vn: 5 };

  function normalizeBrowserLang(raw) {
    var s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s) return 'en';
    if (s === 'id' || s.indexOf('id-') === 0 || s === 'in' || s.indexOf('in-') === 0) return 'id';
    if (s === 'en' || s.indexOf('en-') === 0) return 'en';
    if (s === 'ms' || s.indexOf('ms-') === 0) return 'my';
    if (s === 'hi' || s.indexOf('hi-') === 0) return 'in';
    if (s === 'tl' || s.indexOf('tl-') === 0 || s === 'fil' || s.indexOf('fil-') === 0) return 'ph';
    if (s === 'vi' || s.indexOf('vi-') === 0) return 'vn';
    return 'en';
  }

  function detectInitialLang() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED_LANGS[saved]) {
        return saved;
      }
    } catch (_) {}

    var navLang = '';
    try {
      navLang = navigator.language || (Array.isArray(navigator.languages) && navigator.languages[0]) || '';
    } catch (_) {}
    var detected = normalizeBrowserLang(navLang);
    try {
      window.localStorage.setItem(STORAGE_KEY, detected);
    } catch (_) {}
    return detected;
  }

  var currentLang = detectInitialLang();

  // Format: [id, en, my, in (Hindi), ph (Tagalog), vn (Vietnamese)]
  var RAW_TEXT_ROWS = [
    // Navigation, Topbar, Sidebar, Footer
    ['Beranda', 'Home', 'Laman Utama', 'होम', 'Tahanan', 'Trang chủ'],
    ['Fitur', 'Features', 'Ciri-ciri', 'विशेषताएं', 'Mga Tampok', 'Tính năng'],
    ['Testimoni', 'Testimonials', 'Testimoni', 'प्रशंसापत्र', 'Mga Testimonya', 'Đánh giá'],
    ['Login', 'Login', 'Log Masuk', 'लॉगिन', 'Mag-login', 'Đăng nhập'],
    ['Logout', 'Logout', 'Log Keluar', 'लॉगआउट', 'Mag-logout', 'Đăng xuất'],
    ['Lobby', 'Lobby', 'Lobi', 'लॉबी', 'Lobby', 'Sảnh chính'],
    ['Dana Klub', 'Club Funds', 'Dana Kelab', 'क्लब फंड', 'Pondo ng Club', 'Quỹ Câu lạc bộ'],
    ['Market', 'Market', 'Pasaran', 'मार्केट', 'Merkado', 'Thị trường'],
    ['Gratis Currency', 'Free Currency', 'Currency Percuma', 'मुफ़्त करेंसी', 'Libreng Currency', 'Currency Miễn phí'],
    ['Cari Pemain/Manager/Tim...', 'Search Player/Manager/Team...', 'Cari Pemain/Pengurus/Pasukan...', 'खिलाड़ी/मैनेजर/टीम खोजें...', 'Maghanap ng Player/Manager/Team...', 'Tìm Tuyển thủ/Quản lý/Đội...'],
    ['Server Time (London)', 'Server Time (London)', 'Masa Pelayan (London)', 'सर्वर समय (लंदन)', 'Oras ng Server (London)', 'Giờ Máy chủ (London)'],
    ['Reset harian: 00:00 London', 'Daily reset: 00:00 London', 'Tetapan semula harian: 00:00 London', 'दैनिक रीसेट: 00:00 लंदन', 'Araw-araw na reset: 00:00 London', 'Đặt lại hằng ngày: 00:00 London'],
    ['Pendanaan Klub', 'Club Funding', 'Pembiayaan Kelab', 'क्लब फंडिंग', 'Pagpopondo ng Club', 'Nạp quỹ Câu lạc bộ'],
    ['Pemain', 'Players', 'Pemain', 'खिलाड़ी', 'Mga Manlalaro', 'Tuyển thủ'],
    ['Taktik', 'Tactics', 'Taktik', 'रणनीति', 'Taktika', 'Chiến thuật'],
    ['Pertandingan', 'Matches', 'Perlawanan', 'मैच', 'Mga Laban', 'Trận đấu'],
    ['Latihan', 'Training', 'Latihan', 'प्रशिक्षण', 'Pagsasanay', 'Luyện tập'],
    ['Shop Konsumsi', 'Consumables Shop', 'Kedai Penggunaan', 'कंज्यूमेबल शॉप', 'Tindahan ng Konsumo', 'Cửa hàng Tiêu hao'],
    ['Transfer', 'Transfer', 'Pemindahan', 'ट्रांसफर', 'Paglipat', 'Chuyển nhượng'],
    ['Akademi Muda', 'Youth Academy', 'Akademi Muda', 'यूथ अकादमी', 'Akademya ng Kabataan', 'Học viện Trẻ'],
    ['Kantor', 'Office', 'Pejabat', 'कार्यालय', 'Opisina', 'Văn phòng'],
    ['Tim Teknis', 'Technical Staff', 'Staf Teknikal', 'तकनीकी स्टाफ', 'Teknikal na Staff', 'Đội ngũ Kỹ thuật'],
    ['Stadion', 'Stadium', 'Stadium', 'स्टेडियम', 'Estadyum', 'Sân vận động'],
    ['Liga Prediksi', 'Prediction League', 'Liga Ramalan', 'भविष्यवाणी लीग', 'Liga ng Hula', 'Giải Dự đoán'],
    ['Financial Market', 'Financial Market', 'Pasaran Kewangan', 'फ़ाइनेंशियल मार्केट', 'Pamilihang Pinansyal', 'Thị trường Tài chính'],
    ['Lelang Referral', 'Referral Auction', 'Lelongan Rujukan', 'रेफ़रल नीलामी', 'Subasta ng Referral', 'Đấu giá Giới thiệu'],
    ['Akun Saya', 'My Account', 'Akaun Saya', 'मेरा खाता', 'Aking Account', 'Tài khoản của tôi'],
    ['Energi Tim', 'Team Energy', 'Tenaga Pasukan', 'टीम ऊर्जा', 'Enerhiya ng Koponan', 'Năng lượng Đội'],
    ['Memuat...', 'Loading...', 'Memuatkan...', 'लोड हो रहा है...', 'Naglo-load...', 'Đang tải...'],
    ['Tamu', 'Guest', 'Tetamu', 'अतिथि', 'Bisita', 'Khách'],
    ['Klub Saya', 'My Club', 'Kelab Saya', 'मेरा क्लब', 'Aking Club', 'Câu lạc bộ của tôi'],
    ['Tentang Kami', 'About Us', 'Tentang Kami', 'हमारे बारे में', 'Tungkol sa Amin', 'Về chúng tôi'],
    ['Privacy Policy', 'Privacy Policy', 'Dasar Privasi', 'गोपनीयता नीति', 'Patakaran sa Privacy', 'Chính sách Bảo mật'],
    ['Terms of Service', 'Terms of Service', 'Syarat Perkhidmatan', 'सेवा की शर्तें', 'Mga Tuntunin ng Serbisyo', 'Điều khoản Dịch vụ'],
    ['Copyright © 2026 EsportBos.com - All Rights Reserved', 'Copyright © 2026 EsportBos.com - All Rights Reserved', 'Hak Cipta © 2026 EsportBos.com - Hak Cipta Terpelihara', 'कॉपीराइट © 2026 EsportBos.com - सर्वाधिकार सुरक्षित', 'Karapatang-ari © 2026 EsportBos.com - Lahat ng Karapatan ay Nakalaan', 'Bản quyền © 2026 EsportBos.com - Bảo lưu mọi quyền'],
    ['Diproduksi oleh Solok Studio', 'Produced by Solok Studio', 'Diterbitkan oleh Solok Studio', 'Solok Studio द्वारा निर्मित', 'Ginawa ng Solok Studio', 'Sản xuất bởi Solok Studio'],
    ['Masuk / Main', 'Play / Sign In', 'Log Masuk / Main', 'खेलें / साइन इन करें', 'Maglaro / Mag-sign In', 'Chơi / Đăng nhập'],

    // Page Titles (<title>)
    ['EsportBos - Jadilah Bos Esports Terkenal Dunia!', 'EsportBos - Become a World-Famous Esports Boss!', 'EsportBos - Jadilah Bos Esports Terkenal Dunia!', 'EsportBos - दुनिया के प्रसिद्ध ईस्पोर्ट्स बॉस बनें!', 'EsportBos - Maging Sikat na Esports Boss sa Mundo!', 'EsportBos - Trở thành Ông trùm Esports Nổi tiếng Thế giới!'],
    ['EsportBos - Dashboard Manager', 'EsportBos - Manager Dashboard', 'EsportBos - Papan Pemuka Pengurus', 'EsportBos - मैनेजर डैशबोर्ड', 'EsportBos - Dashboard ng Manager', 'EsportBos - Bảng điều khiển Quản lý'],
    ['EsportBos - Roster Pemain', 'EsportBos - Player Roster', 'EsportBos - Senarai Pemain', 'EsportBos - खिलाड़ी रोस्टर', 'EsportBos - Roster ng Manlalaro', 'EsportBos - Đội hình Tuyển thủ'],
    ['EsportBos - Taktik & Strategi', 'EsportBos - Tactics & Strategy', 'EsportBos - Taktik & Strategi', 'EsportBos - रणनीति और योजना', 'EsportBos - Taktika at Estratehiya', 'EsportBos - Chiến thuật & Chiến lược'],
    ['EsportBos - Pertandingan', 'EsportBos - Matches', 'EsportBos - Perlawanan', 'EsportBos - मैच', 'EsportBos - Mga Laban', 'EsportBos - Trận đấu'],
    ['EsportBos - Latihan', 'EsportBos - Training', 'EsportBos - Latihan', 'EsportBos - प्रशिक्षण', 'EsportBos - Pagsasanay', 'EsportBos - Luyện tập'],
    ['EsportBos - Shop Konsumsi & Energi', 'EsportBos - Consumables & Energy Shop', 'EsportBos - Kedai Penggunaan & Tenaga', 'EsportBos - कंज्यूमेबल्स और ऊर्जा शॉप', 'EsportBos - Tindahan ng Konsumo at Enerhiya', 'EsportBos - Cửa hàng Tiêu hao & Năng lượng'],
    ['EsportBos - Transfer Market', 'EsportBos - Transfer Market', 'EsportBos - Pasaran Pemindahan', 'EsportBos - ट्रांसफर मार्केट', 'EsportBos - Merkado ng Paglipat', 'EsportBos - Thị trường Chuyển nhượng'],
    ['EsportBos - Akademi Muda', 'EsportBos - Youth Academy', 'EsportBos - Akademi Muda', 'EsportBos - यूथ अकादमी', 'EsportBos - Akademya ng Kabataan', 'EsportBos - Học viện Trẻ'],
    ['EsportBos - Kantor Pusat', 'EsportBos - Headquarters', 'EsportBos - Ibu Pejabat', 'EsportBos - मुख्यालय', 'EsportBos - Punong Opisina', 'EsportBos - Trụ sở Chính'],
    ['EsportBos - Tim Teknis', 'EsportBos - Technical Staff', 'EsportBos - Staf Teknikal', 'EsportBos - तकनीकी स्टाफ', 'EsportBos - Teknikal na Staff', 'EsportBos - Đội ngũ Kỹ thuật'],
    ['EsportBos - Stadion', 'EsportBos - Stadium', 'EsportBos - Stadium', 'EsportBos - स्टेडियम', 'EsportBos - Estadyum', 'EsportBos - Sân vận động'],
    ['EsportBos - Liga Prediksi', 'EsportBos - Prediction League', 'EsportBos - Liga Ramalan', 'EsportBos - भविष्यवाणी लीग', 'EsportBos - Liga ng Hula', 'EsportBos - Giải Dự đoán'],
    ['EsportBos - Financial Market', 'EsportBos - Financial Market', 'EsportBos - Pasaran Kewangan', 'EsportBos - फ़ाइनेंशियल मार्केट', 'EsportBos - Pamilihang Pinansyal', 'EsportBos - Thị trường Tài chính'],
    ['EsportBos - Lelang Referral', 'EsportBos - Referral Auction', 'EsportBos - Lelongan Rujukan', 'EsportBos - रेफ़रल नीलामी', 'EsportBos - Subasta ng Referral', 'EsportBos - Đấu giá Giới thiệu'],
    ['EsportBos - Akun Saya', 'EsportBos - My Account', 'EsportBos - Akaun Saya', 'EsportBos - मेरा खाता', 'EsportBos - Aking Account', 'EsportBos - Tài khoản của tôi'],
    ['EsportBos - Dana Klub', 'EsportBos - Club Funds', 'EsportBos - Dana Kelab', 'EsportBos - क्लब फंड', 'EsportBos - Pondo ng Club', 'EsportBos - Quỹ Câu lạc bộ'],
    ['EsportBos - Pendanaan Klub', 'EsportBos - Club Funding', 'EsportBos - Pembiayaan Kelab', 'EsportBos - क्लब फंडिंग', 'EsportBos - Pagpopondo ng Club', 'EsportBos - Nạp quỹ Câu lạc bộ'],
    ['EsportBos - Danai Akun Anda Dengan Offers', 'EsportBos - Fund Your Account With Offers', 'EsportBos - Danai Akaun Anda Dengan Tawaran', 'EsportBos - ऑफ़र के साथ अपने खाते में फ़ंड जोड़ें', 'EsportBos - Pondohan ang Iyong Account Gamit ang mga Offer', 'EsportBos - Nạp tài khoản bằng Ưu đãi'],
    ['EsportBos - Peringkat Kontes Offers', 'EsportBos - Offers Contest Ranking', 'EsportBos - Kedudukan Peraduan Tawaran', 'EsportBos - ऑफ़र प्रतियोगिता रैंकिंग', 'EsportBos - Ranggo ng Paligsahan sa mga Offer', 'EsportBos - Bảng xếp hạng Cuộc thi Ưu đãi'],
    ['EsportBos - Dashboard Owner', 'EsportBos - Owner Dashboard', 'EsportBos - Papan Pemuka Pemilik', 'EsportBos - ओनर डैशबोर्ड', 'EsportBos - Dashboard ng May-ari', 'EsportBos - Bảng điều khiển Chủ sở hữu'],
    ['EsportBos - Verifikasi Admin Dashboard', 'EsportBos - Admin Verification', 'EsportBos - Pengesahan Pentadbir', 'EsportBos - एडमिन सत्यापन', 'EsportBos - Pagberipika ng Admin', 'EsportBos - Xác minh Quản trị viên'],
    ['EsportBos - Payment Callback', 'EsportBos - Payment Callback', 'EsportBos - Panggilan Balik Pembayaran', 'EsportBos - भुगतान कॉलबैक', 'EsportBos - Callback ng Pagbabayad', 'EsportBos - Xử lý Thanh toán'],
    ['Pembayaran Berhasil - EsportBos', 'Payment Success - EsportBos', 'Pembayaran Berjaya - EsportBos', 'भुगतान सफल - EsportBos', 'Matagumpay ang Pagbabayad - EsportBos', 'Thanh toán Thành công - EsportBos'],
    ['Tentang EsportBos (About Us) & Panduan Bermain — Solok Studio', 'About EsportBos & How to Play Guide — Solok Studio', 'Tentang EsportBos & Panduan Bermain — Solok Studio', 'EsportBos के बारे में और खेलने की गाइड — Solok Studio', 'Tungkol sa EsportBos at Gabay sa Paglalaro — Solok Studio', 'Về EsportBos & Hướng dẫn Chơi — Solok Studio'],
    ['Kebijakan Privasi — EsportBos', 'Privacy Policy — EsportBos', 'Dasar Privasi — EsportBos', 'गोपनीयता नीति — EsportBos', 'Patakaran sa Privacy — EsportBos', 'Chính sách Bảo mật — EsportBos'],
    ['Kebijakan Privasi (Privacy Policy) — EsportBos', 'Privacy Policy — EsportBos', 'Dasar Privasi — EsportBos', 'गोपनीयता नीति — EsportBos', 'Patakaran sa Privacy — EsportBos', 'Chính sách Bảo mật — EsportBos'],
    ['Syarat & Ketentuan — EsportBos', 'Terms of Service — EsportBos', 'Syarat Perkhidmatan — EsportBos', 'सेवा की शर्तें — EsportBos', 'Mga Tuntunin ng Serbisyo — EsportBos', 'Điều khoản Dịch vụ — EsportBos'],
    ['Syarat & Ketentuan (Terms of Service) — EsportBos', 'Terms of Service — EsportBos', 'Syarat & Ketentuan (Syarat Perkhidmatan) — EsportBos', 'सेवा की शर्तें — EsportBos', 'Mga Tuntunin ng Serbisyo — EsportBos', 'Điều khoản Dịch vụ — EsportBos'],

    // Index / Landing / Login / Register
    ['Jadilah Bos Esports Terkenal Dunia!', 'Become a World-Famous Esports Boss!', 'Jadilah Bos Esports Terkenal Dunia!', 'दुनिया के प्रसिद्ध ईस्पोर्ट्स बॉस बनें!', 'Maging Sikat na Esports Boss sa Mundo!', 'Trở thành Ông trùm Esports Nổi tiếng Thế giới!'],
    ['Rekrut pemain bintang, menangkan turnamen internasional, bangun kerajaan esports-mu!', 'Recruit star players, win international tournaments, build your esports empire!', 'Rekrut pemain bintang, menangi kejohanan antarabangsa, bina empayar esports anda!', 'स्टार खिलाड़ियों की भर्ती करें, अंतर्राष्ट्रीय टूर्नामेंट जीतें, अपना ईस्पोर्ट्स साम्राज्य बनाएं!', 'Mag-recruit ng mga star player, manalo sa mga international tournament, itayo ang iyong esports empire!', 'Chiêu mộ tuyển thủ ngôi sao, vô địch giải đấu quốc tế, xây dựng đế chế esports của bạn!'],
    ['Masuk ke EsportBos', 'Sign In to EsportBos', 'Log Masuk ke EsportBos', 'EsportBos में साइन इन करें', 'Mag-sign In sa EsportBos', 'Đăng nhập vào EsportBos'],
    ['Email', 'Email', 'E-mel', 'ईमेल', 'Email', 'Email'],
    ['Password', 'Password', 'Kata Laluan', 'पासवर्ड', 'Password', 'Mật khẩu'],
    ['atau', 'or', 'atau', 'या', 'o', 'hoặc'],
    ['Daftar Sekarang - GRATIS!', 'Register Now - FREE!', 'Daftar Sekarang - PERCUMA!', 'अभी रजिस्टर करें - मुफ़्त!', 'Magparehistro Ngayon - LIBRE!', 'Đăng ký Ngay - MIỄN PHÍ!'],
    ['Register di sini', 'Register here', 'Daftar di sini', 'यहाँ रजिस्टर करें', 'Magparehistro dito', 'Đăng ký tại đây'],
    ['Daftar EsportBos', 'Register EsportBos', 'Daftar EsportBos', 'EsportBos रजिस्टर करें', 'Magparehistro sa EsportBos', 'Đăng ký EsportBos'],
    ['Username', 'Username', 'Nama Pengguna', 'यूज़रनेम', 'Username', 'Tên người dùng'],
    ['Password (min 6 karakter)', 'Password (min 6 characters)', 'Kata Laluan (min 6 aksara)', 'पासवर्ड (न्यूनतम 6 अक्षर)', 'Password (hindi bababa sa 6 na karakter)', 'Mật khẩu (tối thiểu 6 ký tự)'],
    ['Nama Klub', 'Club Name', 'Nama Kelab', 'क्लब का नाम', 'Pangalan ng Club', 'Tên Câu lạc bộ'],
    ['Contoh: RRQ Hoshi, Garuda FC', 'Example: RRQ Hoshi, Garuda FC', 'Contoh: RRQ Hoshi, Garuda FC', 'उदाहरण: RRQ Hoshi, Garuda FC', 'Halimbawa: RRQ Hoshi, Garuda FC', 'Ví dụ: RRQ Hoshi, Garuda FC'],
    ['Pilih nama klub impianmu! (Bisa diganti nanti)', 'Choose your dream club name! (Can be changed later)', 'Pilih nama kelab impian anda! (Boleh ditukar nanti)', 'अपने सपनों के क्लब का नाम चुनें! (बाद में बदला जा सकता है)', 'Piliin ang pangarap mong pangalan ng club! (Maaaring palitan mamaya)', 'Chọn tên câu lạc bộ mơ ước của bạn! (Có thể đổi sau)'],
    ['Kode Referral (Opsional)', 'Referral Code (Optional)', 'Kod Rujukan (Pilihan)', 'रेफ़रल कोड (वैकल्पिक)', 'Referral Code (Opsyonal)', 'Mã Giới thiệu (Tùy chọn)'],
    ['Masukkan kode referral', 'Enter referral code', 'Masukkan kod rujukan', 'रेफ़रल कोड दर्ज करें', 'Ilagay ang referral code', 'Nhập mã giới thiệu'],
    ['Jika dapat link referral, kode otomatis terisi', 'If you came from a referral link, code fills automatically', 'Jika melalui pautan rujukan, kod diisi secara automatik', 'यदि आप रेफ़रल लिंक से आए हैं, तो कोड अपने आप भर जाता है', 'Kung may referral link, awtomatikong mapupunan ang code', 'Nếu mở từ liên kết giới thiệu, mã sẽ tự động điền'],
    ['Buat Akun', 'Create Account', 'Cipta Akaun', 'खाता बनाएं', 'Gumawa ng Account', 'Tạo Tài khoản'],
    ['Login di sini', 'Login here', 'Log masuk di sini', 'यहाँ लॉगिन करें', 'Mag-login dito', 'Đăng nhập tại đây'],
    ['Lihat Gameplay EsportBos', 'Explore EsportBos Gameplay', 'Lihat Permainan EsportBos', 'EsportBos गेमप्ले देखें', 'Tingnan ang Gameplay ng EsportBos', 'Xem Lối chơi EsportBos'],
    ['Dashboard Manager', 'Manager Dashboard', 'Papan Pemuka Pengurus', 'मैनेजर डैशबोर्ड', 'Dashboard ng Manager', 'Bảng điều khiển Quản lý'],
    ['Manajemen Roster', 'Roster Management', 'Pengurusan Senarai Pemain', 'रोस्टर प्रबंधन', 'Pamamahala ng Roster', 'Quản lý Đội hình'],
    ['Taktik & Draft', 'Tactics & Draft', 'Taktik & Draf', 'रणनीति और ड्राफ्ट', 'Taktika at Draft', 'Chiến thuật & Cấm/Chọn'],
    ['Transfer Market', 'Transfer Market', 'Pasaran Pemindahan', 'ट्रांसफर मार्केट', 'Merkado ng Paglipat', 'Thị trường Chuyển nhượng'],
    ['Turnamen Live', 'Live Tournaments', 'Kejohanan Langsung', 'लाइव टूर्नामेंट', 'Mga Live Tournament', 'Giải đấu Trực tiếp'],
    ['Statistik Tim', 'Team Statistics', 'Statistik Pasukan', 'टीम आँकड़े', 'Estadistika ng Koponan', 'Thống kê Đội'],
    ['Kata Para Bos Esports', 'What Esports Bosses Say', 'Kata Para Bos Esports', 'ईस्पोर्ट्स बॉस क्या कहते हैं', 'Mga Sabi ng Esports Bosses', 'Cảm nhận từ các Ông trùm Esports'],
    ['"Sejak awal game ini rilis, selalu ada update keren dan tantangan baru! Selalu excited liat season baru!"', '"Since this game launched, there have always been cool updates and new challenges! Always excited for a new season!"', '"Sejak permainan ini dilancarkan, sentiasa ada kemas kini hebat dan cabaran baharu! Sentiasa teruja melihat musim baharu!"', '"जब से यह गेम लॉन्च हुआ है, हमेशा शानदार अपडेट और नई चुनौतियाँ आती रही हैं! नए सीज़न के लिए हमेशा उत्साहित रहता हूँ!"', '"Simula nang ilabas ang larong ito, laging may astig na update at bagong hamon! Laging excited sa bagong season!"', '"Từ khi game ra mắt, luôn có các bản cập nhật tuyệt vời và thử thách mới! Luôn hào hứng đón chờ mùa giải mới!"'],
    ['"EsportBos bikin ketagihan! Gue coba iseng, eh malah jadi juara liga 3x musim ini!"', '"EsportBos is addictive! I tried it casually and ended up winning the league 3x this season!"', '"EsportBos memang ketagih! Saya cuba suka-suka, akhirnya jadi juara liga 3x musim ini!"', '"EsportBos बहुत मज़ेदार है! मैंने बस ऐसे ही खेलना शुरू किया और इस सीज़न में 3 बार लीग जीत ली!"', '"Nakakaadik ang EsportBos! Sinubukan ko lang, pero naging champion ako sa liga nang 3x ngayong season!"', '"EsportBos thật sự cuốn hút! Tôi chơi thử cho vui mà lại vô địch giải đấu 3 lần mùa này!"'],
    ['Fitur Unggulan EsportBos', 'EsportBos Key Features', 'Ciri Utama EsportBos', 'EsportBos की मुख्य विशेषताएं', 'Mga Pangunahing Tampok ng EsportBos', 'Tính năng Nổi bật của EsportBos'],
    ['Rekrut 5 pemain bintang, latih mechanics & game sense mereka.', 'Recruit 5 star players, train their mechanics & game sense.', 'Rekrut 5 pemain bintang, latih mekanik & pemahaman permainan mereka.', '5 स्टार खिलाड़ी भर्ती करें, उनके मैकेनिक्स और गेम सेंस को प्रशिक्षित करें।', 'Mag-recruit ng 5 star player, sanayin ang kanilang mechanics at game sense.', 'Chiêu mộ 5 tuyển thủ ngôi sao, rèn luyện kỹ năng & tư duy chiến thuật.'],
    ['Taktik & Draft Phase', 'Tactics & Draft Phase', 'Fasa Taktik & Draf', 'रणनीति और ड्राफ्ट फ़ेज़', 'Taktika at Draft Phase', 'Chiến thuật & Giai đoạn Cấm/Chọn'],
    ['Atur strategi setiap match, pilih hero/agent, dan kalahkan lawan.', 'Set strategy for every match, pick heroes/agents, and defeat opponents.', 'Atur strategi setiap perlawanan, pilih hero/ejen, dan kalahkan lawan.', 'हर मैच की रणनीति बनाएं, हीरो/एजेंट चुनें, और विरोधियों को हराएं।', 'Itakda ang estratehiya sa bawat laban, pumili ng hero/agent, at talunin ang kalaban.', 'Thiết lập chiến thuật mỗi trận, chọn tướng/đặc vụ và đánh bại đối thủ.'],
    ['Bisnis Esports', 'Esports Business', 'Perniagaan Esports', 'ईस्पोर्ट्स व्यवसाय', 'Negosyong Esports', 'Kinh doanh Esports'],
    ['Cari sponsor, upgrade gaming house, kelola gaji pemain.', 'Find sponsors, upgrade your gaming house, and manage player salaries.', 'Cari penaja, naik taraf rumah permainan, dan urus gaji pemain.', 'स्पॉन्सर खोजें, गेमिंग हाउस अपग्रेड करें और खिलाड़ियों के वेतन का प्रबंधन करें।', 'Maghanap ng sponsor, i-upgrade ang gaming house, at pamahalaan ang sahod ng player.', 'Tìm nhà tài trợ, nâng cấp gaming house, quản lý lương tuyển thủ.'],
    ['Komunitas Worldwide', 'Worldwide Community', 'Komuniti Sedunia', 'विश्वव्यापी समुदाय', 'Pandaigdigang Komunidad', 'Cộng đồng Toàn cầu'],
    ['Bersaing dengan manager dari Indonesia dan seluruh dunia!', 'Compete with managers from Indonesia and around the world!', 'Bersaing dengan pengurus dari Indonesia dan seluruh dunia!', 'इंडोनेशिया और दुनिया भर के मैनेजरों के साथ प्रतिस्पर्धा करें!', 'Makipagkumpitensya sa mga manager mula sa Indonesia at buong mundo!', 'Cạnh tranh cùng các nhà quản lý từ Indonesia và khắp thế giới!'],
    ['Verifikasi Turnstile aktif otomatis di esportbos.com', 'Turnstile verification is automatically active on esportbos.com', 'Pengesahan Turnstile aktif secara automatik di esportbos.com', 'esportbos.com पर Turnstile सत्यापन स्वचालित रूप से सक्रिय है', 'Awtomatikong aktibo ang Turnstile verification sa esportbos.com', 'Xác minh Turnstile tự động kích hoạt trên esportbos.com'],
    ['Menghubungkan...', 'Connecting...', 'Menghubungkan...', 'कनेक्ट हो रहा है...', 'Kumokonekta...', 'Đang kết nối...'],
    ['Memproses...', 'Processing...', 'Memproses...', 'प्रोसेस हो रहा है...', 'Pinoproseso...', 'Đang xử lý...'],

    // Offers & Offers Contest Pages
    ['Danai Akun Anda Dengan Offers', 'Fund Your Account With Offers', 'Danai Akaun Anda Dengan Tawaran', 'ऑफ़र के साथ अपने खाते में फ़ंड जोड़ें', 'Pondohan ang Iyong Account Gamit ang mga Offer', 'Nạp Tài khoản Bằng Ưu đãi'],
    ['Peringkat Kontes Offers', 'Offers Contest Ranking', 'Kedudukan Peraduan Tawaran', 'ऑफ़र प्रतियोगिता रैंकिंग', 'Ranggo ng Paligsahan sa mga Offer', 'Bảng xếp hạng Cuộc thi Ưu đãi'],
    ['Temukan offer menarik pada daftar jaringan ini, Anda dapat menjawab survei. Anda akan dibayar di dalam game untuk setiap tugas yang berhasil.', 'Find an interesting offer in the network in this list, you can answer surveys. You will get paid in game for every successful action.', 'Cari tawaran menarik dalam rangkaian dalam senarai ini, anda boleh menjawab tinjauan. Anda akan dibayar dalam permainan untuk setiap tindakan yang berjaya.', 'इस सूची के नेटवर्क में एक दिलचस्प ऑफ़र खोजें, आप सर्वेक्षणों के उत्तर दे सकते हैं। हर सफल गतिविधि के लिए आपको गेम में भुगतान किया जाएगा।', 'Humanap ng kawili-wiling offer sa network sa listahang ito, maaari kang sumagot ng mga survey. Babayaran ka sa laro para sa bawat matagumpay na aksyon.', 'Tìm một ưu đãi thú vị trong mạng lưới từ danh sách này, bạn có thể trả lời khảo sát. Bạn sẽ nhận thưởng trong game cho mỗi lượt hoàn thành thành công.'],
    ['- Pastikan Anda mematikan pemblokir iklan atau Anda mungkin tidak melihat offer yang tersedia.', '- Make sure you turn off ad blockers or you may not see the offers.', '- Pastikan anda mematikan penyekat iklan atau anda mungkin tidak melihat tawaran tersebut.', '- सुनिश्चित करें कि आप ऐड ब्लॉकर बंद कर दें, अन्यथा आपको ऑफ़र दिखाई नहीं दे सकते हैं।', '- Tiyaking patayin ang mga ad blocker o baka hindi mo makita ang mga offer.', '- Đảm bảo bạn đã tắt trình chặn quảng cáo, nếu không bạn có thể sẽ không thấy các ưu đãi.'],
    ['- Menggunakan VPN atau proxy untuk menyembunyikan IP asli Anda melanggar aturan permainan.', '- Using VPNs or proxies to hide your real IP is against the game rules.', '- Menggunakan VPN atau proksi untuk menyembunyikan IP sebenar anda adalah melanggar peraturan permainan.', '- अपना असली IP छिपाने के लिए VPN या प्रॉक्सी का उपयोग करना गेम के नियमों के विरुद्ध है।', '- Ang paggamit ng VPN o proxy upang itago ang iyong tunay na IP ay labag sa mga patakaran ng laro.', '- Việc sử dụng VPN hoặc proxy để ẩn IP thật của bạn là vi phạm quy tắc trò chơi.'],
    ['Pilih Jaringan', 'Select Network', 'Pilih Rangkaian', 'नेटवर्क चुनें', 'Pumili ng Network', 'Chọn Mạng lưới'],
    ['Jaringan', 'Network', 'Rangkaian', 'नेटवर्क', 'Network', 'Mạng lưới'],
    ['Offer Selesai', 'Offers Completed', 'Tawaran Selesai', 'पूर्ण ऑफ़र', 'Mga Natapos na Offer', 'Ưu đãi đã Hoàn thành'],
    ['Total Pembayaran Currency', 'Total Currency Payout', 'Jumlah Bayaran Currency', 'कुल करेंसी भुगतान', 'Kabuuang Bayad na Currency', 'Tổng Currency Đã nhận'],
    ['Status', 'Status', 'Status', 'स्थिति', 'Katayuan', 'Trạng thái'],
    ['AKTIF', 'ACTIVE', 'AKTIF', 'सक्रिय', 'AKTIBO', 'HOẠT ĐỘNG'],
    ['Buka Survei', 'Open Surveys', 'Buka Tinjauan', 'सर्वे खोलें', 'Buksan ang mga Survey', 'Mở Khảo sát'],
    ['Segera Hadir', 'Coming Soon', 'Akan Datang', 'जल्द आ रहा है', 'Malapit Na', 'Sắp ra mắt'],
    ['Pembayaran Terbaru', 'Latest Payouts', 'Bayaran Terkini', 'नवीनतम भुगतान', 'Mga Pinakabagong Payout', 'Thanh toán Mới nhất'],
    ['Nama', 'Name', 'Nama', 'नाम', 'Pangalan', 'Tên'],
    ['Currency', 'Currency', 'Currency', 'करेंसी', 'Currency', 'Currency'],
    ['Waktu', 'When', 'Bila', 'कब', 'Kailan', 'Khi nào'],
    ['Memuat pembayaran terbaru...', 'Loading latest payouts...', 'Memuatkan bayaran terkini...', 'नवीनतम भुगतान लोड हो रहे हैं...', 'Nilo-load ang mga pinakabagong payout...', 'Đang tải danh sách thanh toán mới nhất...'],
    ['Belum ada pembayaran.', 'No payouts yet.', 'Belum ada bayaran lagi.', 'अभी तक कोई भुगतान नहीं।', 'Wala pang mga payout.', 'Chưa có thanh toán nào.'],
    ['Belum ada pembayaran. Jadilah yang pertama menyelesaikan survei.', 'No payouts yet. Be the first to complete a survey.', 'Belum ada bayaran lagi. Jadilah yang pertama melengkapkan tinjauan.', 'अभी तक कोई भुगतान नहीं। सर्वे पूरा करने वाले पहले खिलाड़ी बनें।', 'Wala pang payout. Maging una sa pagkumpleto ng survey.', 'Chưa có thanh toán nào. Hãy là người đầu tiên hoàn thành khảo sát.'],
    ['Ke Halaman Offers', 'Go to Offers Wall', 'Pergi ke Dinding Tawaran', 'ऑफ़र वॉल पर जाएं', 'Pumunta sa Offers Wall', 'Đi tới Tường Ưu đãi'],
    ['← Ke Halaman Offers', '← Go to Offers Wall', '← Pergi ke Dinding Tawaran', '← ऑफ़र वॉल पर जाएं', '← Pumunta sa Offers Wall', '← Đi tới Tường Ưu đãi'],
    ['Periode Kontes Saat Ini: Memuat...', 'Current Contest Period: Loading...', 'Tempoh Peraduan Semasa: Memuatkan...', 'वर्तमान प्रतियोगिता अवधि: लोड हो रहा है...', 'Kasalukuyang Panahon ng Paligsahan: Naglo-load...', 'Kỳ Cuộc thi Hiện tại: Đang tải...'],
    ['Statistik Kontes Saat Ini', 'Current Contest Stats', 'Statistik Peraduan Semasa', 'वर्तमान प्रतियोगिता आँकड़े', 'Mga Estadistika ng Kasalukuyang Paligsahan', 'Thống kê Cuộc thi Hiện tại'],
    ['Total Pendapatan', 'Total Earned', 'Jumlah Diperoleh', 'कुल अर्जित', 'Kabuuang Kinita', 'Tổng Đã kiếm'],
    ['Peringkat', 'Place', 'Tempat', 'स्थान', 'Puwesto', 'Hạng'],
    ['Hadiah', 'Prize', 'Hadiah', 'पुरस्कार', 'Premyo', 'Phần thưởng'],
    ['Juara 1', '1st', 'Pertama', 'पहला', 'Ika-1', 'Hạng 1'],
    ['Juara 2', '2nd', 'Kedua', 'दूसरा', 'Ika-2', 'Hạng 2'],
    ['Juara 3', '3rd', 'Ketiga', 'तीसरा', 'Ika-3', 'Hạng 3'],
    ['Peringkat Periode Saat Ini', 'Current Period Ranking', 'Kedudukan Tempoh Semasa', 'वर्तमान अवधि रैंकिंग', 'Ranggo ng Kasalukuyang Panahon', 'Bảng xếp hạng Kỳ Hiện tại'],
    ['Currency Diperoleh', 'Currency Earned', 'Currency Diperoleh', 'अर्जित करेंसी', 'Kinitang Currency', 'Currency Kiếm được'],
    ['Memuat peringkat kontes...', 'Loading contest ranking...', 'Memuatkan kedudukan peraduan...', 'प्रतियोगिता रैंकिंग लोड हो रही है...', 'Nilo-load ang ranggo ng paligsahan...', 'Đang tải bảng xếp hạng cuộc thi...'],
    ['Belum ada peserta.', 'No participants yet.', 'Belum ada peserta lagi.', 'अभी तक कोई प्रतिभागी नहीं।', 'Wala pang mga kalahok.', 'Chưa có người tham gia.'],
    ['Silakan login di index.html terlebih dahulu untuk membuka survei TheoremReach.', 'Please log in at index.html first to open TheoremReach surveys.', 'Sila log masuk di index.html dahulu untuk membuka tinjauan TheoremReach.', 'TheoremReach सर्वे खोलने के लिए कृपया पहले index.html पर लॉगिन करें।', 'Mangyaring mag-login muna sa index.html upang mabuksan ang mga survey ng TheoremReach.', 'Vui lòng đăng nhập tại index.html trước để mở khảo sát TheoremReach.'],
    ['Survei TheoremReach sedang dikonfigurasi. Silakan cek kembali sebentar lagi.', 'TheoremReach surveys are being configured. Please check back shortly.', 'Tinjauan TheoremReach sedang dikonfigurasikan. Sila semak semula sebentar lagi.', 'TheoremReach सर्वे कॉन्फ़िगर किए जा रहे हैं। कृपया थोड़ी देर में पुनः देखें।', 'Inaayos pa ang mga survey ng TheoremReach. Mangyaring bumalik maya-maya.', 'Khảo sát TheoremReach đang được cấu hình. Vui lòng quay lại sau ít phút.'],

    // Financial Market
    ['Pasar Mata Uang EsportBos (1 Diamond = 1.000 Gold = 1.000.000 Currency)', 'EsportBos Currency Market (1 Diamond = 1,000 Gold = 1,000,000 Currency)', 'Pasaran Mata Wang EsportBos (1 Diamond = 1,000 Gold = 1,000,000 Currency)', 'EsportBos करेंसी मार्केट (1 डायमंड = 1,000 गोल्ड = 1,000,000 करेंसी)', 'Merkado ng Salapi ng EsportBos (1 Diamond = 1,000 Gold = 1,000,000 Currency)', 'Thị trường Tiền tệ EsportBos (1 Diamond = 1.000 Gold = 1.000.000 Currency)'],
    ['Diamond', 'Diamond', 'Diamond', 'डायमंड', 'Diamond', 'Diamond'],
    ['Gold', 'Gold', 'Gold', 'गोल्ड', 'Gold', 'Gold'],
    ['Premium Currency', 'Premium Currency', 'Mata Wang Premium', 'प्रीमियम करेंसी', 'Premium na Currency', 'Tiền tệ Cao cấp'],
    ['Global Currency', 'Global Currency', 'Mata Wang Global', 'ग्लोबल करेंसी', 'Pandaigdigang Currency', 'Tiền tệ Toàn cầu'],
    ['Local Currency', 'Local Currency', 'Mata Wang Tempatan', 'लोकल करेंसी', 'Lokal na Currency', 'Tiền tệ Nội bộ'],
    ['Kurs Resmi EsportBos', 'Official EsportBos Exchange Rate', 'Kadar Pertukaran Rasmi EsportBos', 'EsportBos आधिकारिक विनिमय दर', 'Opisyal na Palitan ng EsportBos', 'Tỷ giá Chính thức EsportBos'],
    ['Kurs dasar: 1 Diamond = 1.000 Gold = 1.000.000 Currency', 'Base rate: 1 Diamond = 1,000 Gold = 1,000,000 Currency', 'Kadar asas: 1 Diamond = 1,000 Gold = 1,000,000 Currency', 'आधार दर: 1 डायमंड = 1,000 गोल्ड = 1,000,000 करेंसी', 'Batayang palitan: 1 Diamond = 1,000 Gold = 1,000,000 Currency', 'Tỷ giá gốc: 1 Diamond = 1.000 Gold = 1.000.000 Currency'],
    ['Next Turn', 'Next Turn', 'Giliran Seterusnya', 'अगला टर्न', 'Susunod na Turn', 'Lượt tiếp theo'],
    ['5 Riwayat Turn Terakhir', 'Last 5 Turn History', '5 Sejarah Giliran Terakhir', 'पिछले 5 टर्न का इतिहास', 'Huling 5 Kasaysayan ng Turn', '5 Lịch sử Lượt Gần nhất'],
    ['Memuat riwayat turn...', 'Loading turn history...', 'Memuatkan sejarah giliran...', 'टर्न इतिहास लोड हो रहा है...', 'Nilo-load ang kasaysayan ng turn...', 'Đang tải lịch sử lượt...'],
    ['Belum ada riwayat perubahan turn.', 'No turn history yet.', 'Belum ada sejarah perubahan giliran.', 'अभी तक कोई टर्न परिवर्तन इतिहास नहीं है।', 'Wala pang kasaysayan ng pagbabago ng turn.', 'Chưa có lịch sử thay đổi lượt.'],
    ['Tukar Mata Uang', 'Currency Exchange', 'Tukar Mata Wang', 'मुद्रा विनिमय', 'Palitan ng Salapi', 'Đổi Tiền tệ'],
    ['Kurs dasar 1 Diamond = 1.000 Gold = 1.000.000 Currency. Pajak 10% (Currency→Gold, Gold→Diamond) & Pajak 5% (Diamond→Gold, Gold→Currency).', 'Base rate 1 Diamond = 1,000 Gold = 1,000,000 Currency. 10% tax (Currency→Gold, Gold→Diamond) & 5% tax (Diamond→Gold, Gold→Currency).', 'Kadar asas 1 Diamond = 1,000 Gold = 1,000,000 Currency. Cukai 10% (Currency→Gold, Gold→Diamond) & Cukai 5% (Diamond→Gold, Gold→Currency).', 'आधार दर 1 डायमंड = 1,000 गोल्ड = 1,000,000 करेंसी। 10% कर (करेंसी→गोल्ड, गोल्ड→डायमंड) और 5% कर (डायमंड→गोल्ड, गोल्ड→करेंसी)।', 'Batayang palitan 1 Diamond = 1,000 Gold = 1,000,000 Currency. 10% buwis (Currency→Gold, Gold→Diamond) at 5% buwis (Diamond→Gold, Gold→Currency).', 'Tỷ giá gốc 1 Diamond = 1.000 Gold = 1.000.000 Currency. Thuế 10% (Currency→Gold, Gold→Diamond) & Thuế 5% (Diamond→Gold, Gold→Currency).'],
    ['Isi Contoh 1.000', 'Fill Sample 1,000', 'Isi Contoh 1,000', 'उदाहरण 1,000 भरें', 'Ilagay ang Halimbawa 1,000', 'Điền mẫu 1.000'],
    ['Saldo Currency', 'Currency Balance', 'Baki Currency', 'करेंसी बैलेंस', 'Balanse ng Currency', 'Số dư Currency'],
    ['Saldo Gold', 'Gold Balance', 'Baki Gold', 'गोल्ड बैलेंस', 'Balanse ng Gold', 'Số dư Gold'],
    ['Saldo Diamond', 'Diamond Balance', 'Baki Diamond', 'डायमंड बैलेंस', 'Balanse ng Diamond', 'Số dư Diamond'],
    ['Saldo Diamond:', 'Diamond Balance:', 'Baki Diamond:', 'डायमंड बैलेंस:', 'Balanse ng Diamond:', 'Số dư Diamond:'],
    ['Currency ke Gold', 'Currency to Gold', 'Currency ke Gold', 'करेंसी से गोल्ड', 'Currency papuntang Gold', 'Currency sang Gold'],
    ['Gold ke Diamond', 'Gold to Diamond', 'Gold ke Diamond', 'गोल्ड से डायमंड', 'Gold papuntang Diamond', 'Gold sang Diamond'],
    ['Diamond ke Gold', 'Diamond to Gold', 'Diamond ke Gold', 'डायमंड से गोल्ड', 'Diamond papuntang Gold', 'Diamond sang Gold'],
    ['Gold ke Currency', 'Gold to Currency', 'Gold ke Currency', 'गोल्ड से करेंसी', 'Gold papuntang Currency', 'Gold sang Currency'],
    ['Dari (Currency)', 'From (Currency)', 'Dari (Currency)', 'से (करेंसी)', 'Mula sa (Currency)', 'Từ (Currency)'],
    ['Dari (Gold)', 'From (Gold)', 'Dari (Gold)', 'से (गोल्ड)', 'Mula sa (Gold)', 'Từ (Gold)'],
    ['Dari (Diamond)', 'From (Diamond)', 'Dari (Diamond)', 'से (डायमंड)', 'Mula sa (Diamond)', 'Từ (Diamond)'],
    ['Ke (Gold)', 'To (Gold)', 'Ke (Gold)', 'को (गोल्ड)', 'Papunta sa (Gold)', 'Sang (Gold)'],
    ['Ke (Diamond)', 'To (Diamond)', 'Ke (Diamond)', 'को (डायमंड)', 'Papunta sa (Diamond)', 'Sang (Diamond)'],
    ['Ke (Currency)', 'To (Currency)', 'Ke (Currency)', 'को (करेंसी)', 'Papunta sa (Currency)', 'Sang (Currency)'],
    ['Masukkan jumlah', 'Enter amount', 'Masukkan jumlah', 'राशि दर्ज करें', 'Ilagay ang halaga', 'Nhập số lượng'],
    ['Hasil setelah pajak', 'Net result after tax', 'Hasil selepas cukai', 'कर के बाद परिणाम', 'Resulta pagkatapos ng buwis', 'Kết quả sau thuế'],
    ['TUKAR SEKARANG', 'EXCHANGE NOW', 'TUKAR SEKARANG', 'अभी एक्सचेंज करें', 'I-PALIT NGAYON', 'ĐỔI NGAY'],
    ['Tidak bisa tukar langsung, tukar dulu Diamond ke Gold, lalu Gold ke Currency', 'Direct exchange is not allowed; convert Diamond to Gold first, then Gold to Currency', 'Tidak boleh tukar terus; tukar Diamond kepada Gold dahulu, kemudian Gold kepada Currency', 'सीधा विनिमय संभव नहीं है, पहले डायमंड को गोल्ड में और फिर गोल्ड को करेंसी में बदलें', 'Hindi maaaring direktang magpalit; ipalit muna ang Diamond sa Gold, pagkatapos ay Gold sa Currency', 'Không thể đổi trực tiếp, hãy đổi Diamond sang Gold trước rồi đổi Gold sang Currency'],
    ['Arah konversi tidak valid.', 'Invalid conversion direction.', 'Arah penukaran tidak sah.', 'अमान्य रूपांतरण दिशा।', 'Hindi wastong direksyon ng pagpapalit.', 'Chiều quy đổi không hợp lệ.'],
    ['Masukkan jumlah yang valid!', 'Enter a valid amount!', 'Masukkan jumlah yang sah!', 'मान्य राशि दर्ज करें!', 'Maglagay ng wastong halaga!', 'Nhập số lượng hợp lệ!'],
    ['Transaksi Terbaru', 'Recent Transactions', 'Transaksi Terkini', 'हाल के लेनदेन', 'Mga Pinakabagong Transaksyon', 'Giao dịch Gần đây'],
    ['Memuat transaksi...', 'Loading transactions...', 'Memuatkan transaksi...', 'लेनदेन लोड हो रहे हैं...', 'Nilo-load ang mga transaksyon...', 'Đang tải giao dịch...'],
    ['Belum ada catatan Ledger di server.', 'No Ledger entries on server yet.', 'Belum ada rekod Lejar di pelayan.', 'सर्वर पर अभी तक कोई लेजर प्रविष्टि नहीं है।', 'Wala pang tala ng Ledger sa server.', 'Chưa có bản ghi Sổ cái trên máy chủ.'],
    ['Gagal memuat Ledger dari server.', 'Failed to load Ledger from server.', 'Gagal memuatkan Lejar dari pelayan.', 'सर्वर से लेजर लोड करने में विफल।', 'Nabigong i-load ang Ledger mula sa server.', 'Không thể tải Sổ cái từ máy chủ.'],
    ['Ledger Server Permanen (hanya-baca, tidak dapat diedit atau dihapus)', 'Permanent Server Ledger (read-only, cannot be edited or deleted)', 'Lejar Pelayan Kekal (baca sahaja, tidak boleh disunting atau dipadam)', 'स्थायी सर्वर लेजर (केवल-पठनीय, संपादित या हटाया नहीं जा सकता)', 'Permanenteng Server Ledger (read-only, hindi maaaring baguhin o burahin)', 'Sổ cái Máy chủ Vĩnh viễn (chỉ đọc, không thể sửa hoặc xóa)'],
    ['Withdraw Diamond (Server Withdraw Gate)', 'Withdraw Diamond (Server Withdraw Gate)', 'Pengeluaran Diamond (Gerbang Pelayan)', 'डायमंड निकासी (सर्वर निकासी गेट)', 'Mag-withdraw ng Diamond (Server Withdraw Gate)', 'Rút Diamond (Cổng Rút tiền Máy chủ)'],
    ['Memuat aturan withdraw dari economy.config.json...', 'Loading withdrawal rules...', 'Memuatkan peraturan pengeluaran...', 'निकासी नियम लोड हो रहे हैं...', 'Nilo-load ang mga panuntunan sa pag-withdraw...', 'Đang tải quy tắc rút tiền...'],
    ['1. Umur Akun (Min 90 Hari)', '1. Account Age (Min 90 Days)', '1. Umur Akaun (Min 90 Hari)', '1. खाता आयु (न्यूनतम 90 दिन)', '1. Edad ng Account (Min 90 Araw)', '1. Tuổi Tài khoản (Tối thiểu 90 Ngày)'],
    ['2. Verifikasi KYC', '2. KYC Verification', '2. Pengesahan KYC', '2. KYC सत्यापन', '2. Pagberipika ng KYC', '2. Xác minh KYC'],
    ['3. Saldo Minimum', '3. Minimum Balance', '3. Baki Minimum', '3. न्यूनतम शेष राशि', '3. Minimum na Balanse', '3. Số dư Tối thiểu'],
    ['4. Request Aktif (Maks 1)', '4. Active Requests (Max 1)', '4. Permintaan Aktif (Maks 1)', '4. सक्रिय अनुरोध (अधिकतम 1)', '4. Aktibong Kahilingan (Max 1)', '4. Yêu cầu Đang chờ (Tối đa 1)'],
    ['5. Cooldown (30 Hari)', '5. Cooldown (30 Days)', '5. Tempoh Tunggu (30 Hari)', '5. कूलडाउन (30 दिन)', '5. Cooldown (30 Araw)', '5. Thời gian chờ (30 Ngày)'],
    ['Minimum WD (gross):', 'Minimum WD (gross):', 'Minimum WD (kasar):', 'न्यूनतम निकासी (सकल):', 'Minimum na WD (gross):', 'Rút tối thiểu (gộp):'],
    ['Fee Withdraw:', 'Withdraw Fee:', 'Yuran Pengeluaran:', 'निकासी शुल्क:', 'Bayad sa Pag-withdraw:', 'Phí Rút tiền:'],
    ['Terima Bersih (net):', 'Net Received:', 'Terima Bersih (bersih):', 'शुद्ध प्राप्ति:', 'Malinis na Matatanggap (net):', 'Thực nhận (ròng):'],
    ['Request Withdraw', 'Request Withdraw', 'Mohon Pengeluaran', 'निकासी का अनुरोध करें', 'Humiling ng Withdraw', 'Yêu cầu Rút tiền'],
    ['Verifikasi KYC (Wajib Sebelum Withdraw Pertama)', 'KYC Verification (Required Before First Withdraw)', 'Pengesahan KYC (Wajib Sebelum Pengeluaran Pertama)', 'KYC सत्यापन (पहली निकासी से पहले अनिवार्य)', 'Pagberipika ng KYC (Kinakailangan Bago ang Unang Withdraw)', 'Xác minh KYC (Bắt buộc Trước Lần Rút Đầu tiên)'],
    ['BELUM VERIFIKASI', 'NOT VERIFIED', 'BELUM DISAHKAN', 'असत्यापित', 'HINDI PA BERIPIKADO', 'CHƯA XÁC MINH'],
    ['Nama Lengkap (sesuai KTP)', 'Full Name (as per ID)', 'Nama Penuh (mengikut KP)', 'पूरा नाम (आईडी के अनुसार)', 'Buong Pangalan (ayon sa ID)', 'Họ và Tên (theo CCCD/Hộ chiếu)'],
    ['Nama lengkap', 'Full name', 'Nama penuh', 'पूरा नाम', 'Buong pangalan', 'Họ và tên'],
    ['No. KTP / Paspor', 'ID / Passport No.', 'No. KP / Pasport', 'आईडी / पासपोर्ट नंबर', 'Numero ng ID / Pasaporte', 'Số CCCD / Hộ chiếu'],
    ['Nomor identitas', 'ID number', 'Nombor identiti', 'पहचान संख्या', 'Numero ng ID', 'Số giấy tờ'],
    ['Alamat Wallet USDT', 'USDT Wallet Address', 'Alamat Dompet USDT', 'USDT वॉलेट पता', 'Address ng USDT Wallet', 'Địa chỉ Ví USDT'],
    ['Alamat dompet USDT (TRC20/BEP20)', 'USDT wallet address (TRC20/BEP20)', 'Alamat dompet USDT (TRC20/BEP20)', 'USDT वॉलेट पता (TRC20/BEP20)', 'Address ng USDT wallet (TRC20/BEP20)', 'Địa chỉ ví USDT (TRC20/BEP20)'],
    ['Ajukan KYC', 'Submit KYC', 'Hantar KYC', 'KYC जमा करें', 'Ipasa ang KYC', 'Gửi KYC'],
    ['Antrean Withdraw Anda (Queue)', 'Your Withdraw Queue', 'Giliran Pengeluaran Anda', 'आपकी निकासी कतार', 'Iyong Pila sa Pag-withdraw', 'Hàng đợi Rút tiền của Bạn'],
    ['Belum ada request withdraw.', 'No withdraw requests yet.', 'Belum ada permintaan pengeluaran.', 'अभी तक कोई निकासी अनुरोध नहीं है।', 'Wala pang mga kahilingan sa pag-withdraw.', 'Chưa có yêu cầu rút tiền nào.'],
    ['Terverifikasi', 'Verified', 'Disahkan', 'सत्यापित', 'Beripikado', 'Đã xác minh'],
    ['Menunggu Admin', 'Awaiting Admin', 'Menunggu Pentadbir', 'एडमिन की प्रतीक्षा में', 'Naghihintay ng Admin', 'Chờ Quản trị viên'],
    ['Belum KYC', 'Not Verified', 'Belum KYC', 'KYC नहीं हुआ', 'Wala pang KYC', 'Chưa xác minh KYC'],
    ['Tidak ada (0/1)', 'None (0/1)', 'Tiada (0/1)', 'कोई नहीं (0/1)', 'Wala (0/1)', 'Không có (0/1)'],
    ['Siap (0 hari)', 'Ready (0 days)', 'Sedia (0 hari)', 'तैयार (0 दिन)', 'Handa (0 araw)', 'Sẵn sàng (0 ngày)'],
    ['TERVERIFIKASI', 'VERIFIED', 'DISAHKAN', 'सत्यापित', 'BERIPIKADO', 'ĐÃ XÁC MINH'],
    ['MENUNGGU VERIFIKASI ADMIN', 'PENDING ADMIN VERIFICATION', 'MENUNGGU PENGESAHAN PENTADBIR', 'एडमिन सत्यापन लंबित', 'NAGHIHINTAY NG PAGBERIPIKA NG ADMIN', 'CHỜ QUẢN TRỊ VIÊN XÁC MINH'],

    // Dashboard & Common Gameplay
    ['Peringkat Dunia', 'World Ranking', 'Kedudukan Dunia', 'विश्व रैंकिंग', 'Ranggo sa Mundo', 'Xếp hạng Thế giới'],
    ['Peringkat Nasional', 'National Ranking', 'Kedudukan Kebangsaan', 'राष्ट्रीय रैंकिंग', 'Pambansang Ranggo', 'Xếp hạng Quốc gia'],
    ['Nilai Tim', 'Team Value', 'Nilai Pasukan', 'टीम मूल्य', 'Halaga ng Koponan', 'Giá trị Đội'],
    ['Penghargaan', 'Awards', 'Anugerah', 'पुरस्कार', 'Mga Parangal', 'Danh hiệu'],
    ['Transfer Pemain Terbaru', 'Latest Player Transfers', 'Pemindahan Pemain Terkini', 'नवीनतम खिलाड़ी ट्रांसफर', 'Pinakabagong Paglipat ng Manlalaro', 'Chuyển nhượng Tuyển thủ Mới nhất'],
    ['Bid Transfer Terbaru', 'Latest Transfer Bids', 'Bidaan Pemindahan Terkini', 'नवीनतम ट्रांसफर बोली', 'Pinakabagong Bid sa Paglipat', 'Đấu giá Chuyển nhượng Mới nhất'],
    ['Kalender Pertandingan', 'Match Calendar', 'Kalendar Perlawanan', 'मैच कैलेंडर', 'Kalendaryo ng Laban', 'Lịch Thi đấu'],
    ['Postingan Forum Terbaru', 'Latest Forum Posts', 'Siaran Forum Terkini', 'नवीनतम फ़ोरम पोस्ट', 'Pinakabagong Post sa Forum', 'Bài viết Diễn đàn Mới nhất'],
    ['Pertandingan Terbesar yang Akan Datang', 'Biggest Upcoming Matches', 'Perlawanan Terbesar Akan Datang', 'आने वाले सबसे बड़े मैच', 'Pinakamalalaking Paparating na Laban', 'Các Trận đấu Lớn Sắp tới'],
    ['Topik', 'Topic', 'Topik', 'विषय', 'Paksa', 'Chủ đề'],
    ['Waktu', 'Time', 'Masa', 'समय', 'Oras', 'Thời gian'],
    ['Pos', 'Pos', 'Pos', 'स्थान', 'Pos', 'Vị trí'],
    ['Dari', 'From', 'Dari', 'से', 'Mula', 'Từ'],
    ['Ke', 'To', 'Ke', 'को', 'Sa', 'Đến'],
    ['Nilai Bid', 'Bid Value', 'Nilai Bidaan', 'बोली मूल्य', 'Halaga ng Bid', 'Giá đặt'],
    ['Oleh Tim', 'By Team', 'Oleh Pasukan', 'टीम द्वारा', 'Ng Koponan', 'Bởi Đội'],
    ['Waktu Lalu', 'Time Ago', 'Masa Lalu', 'समय पहले', 'Nakaraan', 'Thời gian trước'],
    ['Belum ada transfer', 'No transfers yet', 'Belum ada pemindahan', 'अभी तक कोई ट्रांसफर नहीं', 'Wala pang paglipat', 'Chưa có chuyển nhượng'],
    ['Belum ada bid', 'No bids yet', 'Belum ada bidaan', 'अभी तक कोई बोली नहीं', 'Wala pang bid', 'Chưa có lượt đặt giá'],
    ['Kandang', 'Home', 'Tuan Rumah', 'होम', 'Home', 'Sân nhà'],
    ['Tandang', 'Away', 'Pelawat', 'अवे', 'Away', 'Sân khách'],
    ['Selesai', 'Finished', 'Selesai', 'समाप्त', 'Tapos na', 'Đã kết thúc'],
    ['Akan Datang', 'Upcoming', 'Akan Datang', 'आगामी', 'Paparating', 'Sắp diễn ra'],
    ['Belum ada pertandingan yang dijadwalkan.', 'No matches scheduled yet.', 'Belum ada perlawanan dijadualkan.', 'अभी तक कोई मैच निर्धारित नहीं है।', 'Wala pang nakatakdang laban.', 'Chưa có trận đấu nào được lên lịch.'],
    ['Belum ada jadwal pertandingan.', 'No match schedule yet.', 'Belum ada jadual perlawanan.', 'अभी तक कोई मैच शेड्यूल नहीं है।', 'Wala pang iskedyul ng laban.', 'Chưa có lịch thi đấu.'],

    // Pemain Page
    ['Manajemen Roster', 'Roster Management', 'Pengurusan Senarai Pemain', 'रोस्टर प्रबंधन', 'Pamamahala ng Roster', 'Quản lý Đội hình'],
    ['Daftar Pemain Tim Saya', 'My Team Player Roster', 'Senarai Pemain Pasukan Saya', 'मेरी टीम के खिलाड़ियों की सूची', 'Listahan ng Manlalaro ng Aking Koponan', 'Danh sách Tuyển thủ Đội tôi'],
    ['Rekrut Pemain Baru', 'Recruit New Player', 'Rekrut Pemain Baharu', 'नए खिलाड़ी की भर्ती करें', 'Mag-recruit ng Bagong Manlalaro', 'Chiêu mộ Tuyển thủ Mới'],
    ['Memuat data pemain...', 'Loading player data...', 'Memuatkan data pemain...', 'खिलाड़ी डेटा लोड हो रहा है...', 'Nilo-load ang datos ng manlalaro...', 'Đang tải dữ liệu tuyển thủ...'],
    ['Belum Ada Pemain', 'No Players Yet', 'Belum Ada Pemain', 'अभी तक कोई खिलाड़ी नहीं', 'Wala Pang Manlalaro', 'Chưa có Tuyển thủ'],
    ['Tim Anda masih kosong. Segera rekrut pemain di menu Transfer!', 'Your team is empty. Recruit players in the Transfer menu!', 'Pasukan anda masih kosong. Segera rekrut pemain di menu Pemindahan!', 'आपकी टीम खाली है। ट्रांसफर मेनू में तुरंत खिलाड़ियों की भर्ती करें!', 'Walang laman ang iyong koponan. Mag-recruit agad sa Transfer menu!', 'Đội của bạn đang trống. Hãy chiêu mộ tuyển thủ ở mục Chuyển nhượng!'],
    ['Rekrut Pemain', 'Recruit Players', 'Rekrut Pemain', 'खिलाड़ी भर्ती करें', 'Mag-recruit ng Manlalaro', 'Chiêu mộ Tuyển thủ'],
    ['Nilai Pasar', 'Market Value', 'Nilai Pasaran', 'बाज़ार मूल्य', 'Halaga sa Merkado', 'Giá trị Thị trường'],
    ['Aktif', 'Active', 'Aktif', 'सक्रिय', 'Aktibo', 'Đang hoạt động'],
    ['Klinik Medis Klub (Currency SINK)', 'Club Medical Clinic (Currency SINK)', 'Klinik Perubatan Kelab (Currency SINK)', 'क्लब मेडिकल क्लिनिक (करेंसी सिंक)', 'Klinika Medikal ng Club (Currency SINK)', 'Phòng Y tế Câu lạc bộ (Tiêu hao Currency)'],
    ['Memproses perawatan medis di server...', 'Processing medical treatment on server...', 'Memproses rawatan perubatan di pelayan...', 'सर्वर पर चिकित्सा उपचार संसाधित हो रहा है...', 'Pinoproseso ang medikal na paggamot sa server...', 'Đang xử lý điều trị y tế trên máy chủ...'],
    ['Perawatan medis berhasil dicatat ke Ledger (sink).', 'Medical treatment recorded in Ledger (sink).', 'Rawatan perubatan berjaya direkodkan dalam Lejar (sink).', 'चिकित्सा उपचार लेजर (सिंक) में दर्ज किया गया।', 'Matagumpay na naitala ang paggamot sa Ledger (sink).', 'Điều trị y tế đã được ghi vào Sổ cái (tiêu hao).'],
    ['Tutup', 'Close', 'Tutup', 'बंद करें', 'Isara', 'Đóng'],

    // Taktik Page
    ['Pusat Taktik & Strategi', 'Tactics & Strategy Center', 'Pusat Taktik & Strategi', 'रणनीति और योजना केंद्र', 'Sentro ng Taktika at Estratehiya', 'Trung tâm Chiến thuật & Chiến lược'],
    ['Formasi', 'Formation', 'Formasi', 'फ़ॉर्मेशन', 'Pormasyon', 'Đội hình'],
    ['Gaya Bermain', 'Play Style', 'Gaya Permainan', 'खेलने की शैली', 'Istilo ng Paglalaro', 'Lối chơi'],
    ['Instruksi Pemain', 'Player Instructions', 'Arahan Pemain', 'खिलाड़ी निर्देश', 'Mga Tagubilin sa Manlalaro', 'Chỉ đạo Tuyển thủ'],
    ['Preset', 'Preset', 'Praset', 'प्रीसेट', 'Preset', 'Thiết lập sẵn'],
    ['Simpan Perubahan', 'Save Changes', 'Simpan Perubahan', 'परिवर्तन सहेजें', 'I-save ang mga Pagbabago', 'Lưu Thay đổi'],
    ['Simpan', 'Save', 'Simpan', 'सहेजें', 'I-save', 'Lưu'],
    ['Status Penguncian Taktik', 'Tactics Lock Status', 'Status Penguncian Taktik', 'रणनीति लॉक स्थिति', 'Katayuan ng Pagkaka-lock ng Taktika', 'Trạng thái Khóa Chiến thuật'],
    ['Atur Formasi Tim', 'Set Team Formation', 'Atur Formasi Pasukan', 'टीम फ़ॉर्मेशन सेट करें', 'Itakda ang Pormasyon ng Koponan', 'Sắp xếp Đội hình'],
    ['Pilih Kapten', 'Select Captain', 'Pilih Kapten', 'कप्तान चुनें', 'Piliin ang Kapitan', 'Chọn Đội trưởng'],
    ['Defensive', 'Defensive', 'Bertahan', 'रक्षात्मक', 'Depensibo', 'Phòng ngự'],
    ['Balanced', 'Balanced', 'Seimbang', 'संतुलित', 'Balanse', 'Cân bằng'],
    ['Aggressive', 'Aggressive', 'Agresif', 'आक्रामक', 'Agresibo', 'Tấn công'],
    ['Agresi', 'Aggression', 'Keagresifan', 'आक्रामकता', 'Agresyon', 'Độ quyết liệt'],
    ['Tempo', 'Tempo', 'Tempo', 'गति', 'Tempo', 'Nhịp độ'],
    ['Belum ada pemain', 'No players yet', 'Belum ada pemain', 'अभी कोई खिलाड़ी नहीं', 'Wala pang manlalaro', 'Chưa có tuyển thủ'],
    ['Taktik tersimpan!', 'Tactics saved!', 'Taktik disimpan!', 'रणनीति सहेजी गई!', 'Na-save ang taktika!', 'Đã lưu chiến thuật!'],
    ['Taktik sedang dikunci 1 jam sebelum pertandingan!', 'Tactics are locked 1 hour before match!', 'Taktik dikunci 1 jam sebelum perlawanan!', 'मैच से 1 घंटे पहले रणनीति लॉक है!', 'Naka-lock ang taktika 1 oras bago ang laban!', 'Chiến thuật đang bị khóa 1 giờ trước trận đấu!'],
    ['Taktik & posisi pemain sedang dikunci (1 jam sebelum pertandingan 20:00 London).', 'Tactics & player positions are locked (1 hour before 20:00 London match).', 'Taktik & kedudukan pemain dikunci (1 jam sebelum perlawanan 20:00 London).', 'रणनीति और खिलाड़ी की स्थिति लॉक है (20:00 लंदन मैच से 1 घंटे पहले)।', 'Naka-lock ang taktika at posisyon ng manlalaro (1 oras bago ang 20:00 London laban).', 'Chiến thuật & vị trí tuyển thủ đang khóa (1 giờ trước trận 20:00 London).'],
    ['Taktik Terbuka', 'Tactics Open', 'Taktik Terbuka', 'रणनीति खुली है', 'Bukas ang Taktika', 'Chiến thuật Đang mở'],
    ['TAKTIK & POSISI DIKUNCI (T-1 JAM SEBELUM MATCH)', 'TACTICS & POSITIONS LOCKED (T-1 HOUR BEFORE MATCH)', 'TAKTIK & KEDUDUKAN DIKUNCI (T-1 JAM SEBELUM PERLAWANAN)', 'रणनीति और स्थिति लॉक (मैच से 1 घंटे पहले)', 'NAKA-LOCK ANG TAKTIKA AT POSISYON (1 ORAS BAGO ANG LABAN)', 'ĐÃ KHÓA CHIẾN THUẬT & VỊ TRÍ (T-1 GIỜ TRƯỚC TRẬN)'],
    ['Terkunci (H-1 Jam Match)', 'Locked (T-1h Match)', 'Dikunci (T-1j Perlawanan)', 'लॉक (मैच से 1 घंटा पहले)', 'Naka-lock (T-1 Oras)', 'Đã khóa (Trước trận 1g)'],

    // Pertandingan Page
    ['Mainkan pertandingan dan dapatkan reward!', 'Play matches and earn rewards!', 'Mainkan perlawanan dan dapatkan ganjaran!', 'मैच खेलें और पुरस्कार पाएं!', 'Maglaro ng mga laban at kumita ng premyo!', 'Thi đấu các trận và nhận phần thưởng!'],
    ['Jadwal', 'Schedule', 'Jadual', 'शेड्यूल', 'Iskedyul', 'Lịch đấu'],
    ['Simulasi', 'Simulation', 'Simulasi', 'सिमुलेशन', 'Simulasyon', 'Mô phỏng'],
    ['Riwayat', 'History', 'Sejarah', 'इतिहास', 'Kasaysayan', 'Lịch sử'],
    ['Jadwal Pertandingan', 'Match Schedule', 'Jadual Perlawanan', 'मैच शेड्यूल', 'Iskedyul ng Laban', 'Lịch Thi đấu'],
    ['Pertandingan yang akan datang untuk tim Anda.', 'Upcoming matches for your team.', 'Perlawanan akan datang untuk pasukan anda.', 'आपकी टीम के आगामी मैच।', 'Mga paparating na laban ng iyong koponan.', 'Các trận đấu sắp tới của đội bạn.'],
    ['Memeriksa jadwal pertandingan harian (20:00 London)...', 'Checking daily match schedule (20:00 London)...', 'Menyemak jadual perlawanan harian (20:00 London)...', 'दैनिक मैच शेड्यूल की जांच हो रही है (20:00 लंदन)...', 'Sinusuri ang araw-araw na iskedyul ng laban (20:00 London)...', 'Đang kiểm tra lịch thi đấu hằng ngày (20:00 London)...'],
    ['Simulasi Pertandingan (vs Bot)', 'Match Simulation (vs Bot)', 'Simulasi Perlawanan (lwn Bot)', 'मैच सिमुलेशन (बॉट के विरुद्ध)', 'Simulasyon ng Laban (vs Bot)', 'Mô phỏng Trận đấu (đấu Bot)'],
    ['MULAI PERTANDINGAN!', 'START MATCH!', 'MULAKAN PERLAWANAN!', 'मैच शुरू करें!', 'SIMULAN ANG LABAN!', 'BẮT ĐẦU TRẬN ĐẤU!'],
    ['Riwayat Pertandingan', 'Match History', 'Sejarah Perlawanan', 'मैच इतिहास', 'Kasaysayan ng Laban', 'Lịch sử Trận đấu'],
    ['Daftar pertandingan yang sudah dimainkan.', 'List of matches already played.', 'Senarai perlawanan yang telah dimainkan.', 'खेले गए मैचों की सूची।', 'Listahan ng mga nilarong laban.', 'Danh sách các trận đấu đã chơi.'],
    ['Belum ada riwayat pertandingan. Ayo main di tab Simulasi!', 'No match history yet. Play in the Simulation tab!', 'Belum ada sejarah perlawanan. Mari bermain di tab Simulasi!', 'अभी कोई मैच इतिहास नहीं है। सिमुलेशन टैब में खेलें!', 'Wala pang kasaysayan ng laban. Maglaro sa Simulation tab!', 'Chưa có lịch sử trận đấu. Hãy chơi tại thẻ Mô phỏng!'],
    ['Match Harian Selesai (Reset 00:00 London)', 'Daily Match Completed (Reset 00:00 London)', 'Perlawanan Harian Selesai (Tetapan Semula 00:00 London)', 'दैनिक मैच पूर्ण (00:00 लंदन रीसेट)', 'Tapos na ang Araw-araw na Laban (Reset 00:00 London)', 'Đã xong Trận Hằng ngày (Đặt lại 00:00 London)'],
    ['Memverifikasi Waktu Server...', 'Verifying Server Time...', 'Mengesahkan Masa Pelayan...', 'सर्वर समय सत्यापित हो रहा है...', 'Biniberipika ang Oras ng Server...', 'Đang xác minh Giờ Máy chủ...'],
    ['Memulai Pertandingan di Server...', 'Starting Match on Server...', 'Memulakan Perlawanan di Pelayan...', 'सर्वर पर मैच शुरू हो रहा है...', 'Sinisimulan ang Laban sa Server...', 'Đang bắt đầu Trận đấu trên Máy chủ...'],
    ['Klaim Hadiah Server...', 'Claiming Server Reward...', 'Menuntut Ganjaran Pelayan...', 'सर्वर पुरस्कार का दावा किया जा रहा है...', 'Kinukuha ang Premyo sa Server...', 'Đang nhận Thưởng từ Máy chủ...'],

    // Latihan Page
    ['Pusat Latihan', 'Training Center', 'Pusat Latihan', 'प्रशिक्षण केंद्र', 'Sentro ng Pagsasanay', 'Trung tâm Luyện tập'],
    ['Tingkatkan kemampuan pemain Anda', 'Improve your players\' abilities', 'Tingkatkan keupayaan pemain anda', 'अपने खिलाड़ियों की क्षमता बढ़ाएं', 'Pahusayin ang kakayahan ng iyong mga manlalaro', 'Nâng cao kỹ năng tuyển thủ của bạn'],
    ['Latihan Individual', 'Individual Training', 'Latihan Individu', 'व्यक्तिगत प्रशिक्षण', 'Indibidwal na Pagsasanay', 'Luyện tập Cá nhân'],
    ['Latihan Tim', 'Team Training', 'Latihan Pasukan', 'टीम प्रशिक्षण', 'Pagsasanay ng Koponan', 'Luyện tập Đội'],
    ['Program', 'Programs', 'Program', 'कार्यक्रम', 'Mga Programa', 'Chương trình'],
    ['Memuat status latihan harian...', 'Loading daily training status...', 'Memuatkan status latihan harian...', 'दैनिक प्रशिक्षण स्थिति लोड हो रही है...', 'Nilo-load ang katayuan ng araw-araw na pagsasanay...', 'Đang tải trạng thái luyện tập hằng ngày...'],
    ['Latihan bersama untuk meningkatkan chemistry tim.', 'Train together to improve team chemistry.', 'Latihan bersama untuk meningkatkan keserasian pasukan.', 'टीम की केमिस्ट्री बढ़ाने के लिए एक साथ प्रशिक्षण लें।', 'Magsanay nang magkasama upang mapabuti ang chemistry ng koponan.', 'Luyện tập cùng nhau để tăng sự gắn kết toàn đội.'],
    ['Fitur latihan tim akan segera hadir!', 'Team training feature coming soon!', 'Ciri latihan pasukan akan datang tidak lama lagi!', 'टीम प्रशिक्षण सुविधा जल्द ही आ रही है!', 'Malapit nang dumating ang feature ng pagsasanay ng koponan!', 'Tính năng luyện tập đội sẽ sớm ra mắt!'],
    ['Program Latihan', 'Training Programs', 'Program Latihan', 'प्रशिक्षण कार्यक्रम', 'Mga Programa sa Pagsasanay', 'Chương trình Luyện tập'],
    ['Program latihan khusus akan segera hadir!', 'Special training programs coming soon!', 'Program latihan khas akan datang tidak lama lagi!', 'विशेष प्रशिक्षण कार्यक्रम जल्द ही आ रहे हैं!', 'Malapit nang dumating ang mga espesyal na programa sa pagsasanay!', 'Các chương trình luyện tập đặc biệt sẽ sớm ra mắt!'],
    ['Sesi Latihan Harian Selesai (1/1)', 'Daily Training Session Completed (1/1)', 'Sesi Latihan Harian Selesai (1/1)', 'दैनिक प्रशिक्षण सत्र पूर्ण (1/1)', 'Tapos na ang Araw-araw na Pagsasanay (1/1)', 'Hoàn thành Buổi tập Hằng ngày (1/1)'],
    ['Kuota Tersedia (0/1)', 'Quota Available (0/1)', 'Kuota Tersedia (0/1)', 'कोटा उपलब्ध (0/1)', 'May Natitirang Quota (0/1)', 'Còn lượt tập (0/1)'],
    ['Kuota Harian Terpakai (1/1)', 'Daily Quota Used (1/1)', 'Kuota Harian Digunakan (1/1)', 'दैनिक कोटा उपयोग किया गया (1/1)', 'Nagamit na ang Araw-araw na Quota (1/1)', 'Đã dùng hết lượt hôm nay (1/1)'],
    ['Skill Maksimal (99)', 'Max Skill (99)', 'Kemahiran Maksimum (99)', 'अधिकतम कौशल (99)', 'Pinakamataas na Skill (99)', 'Kỹ năng Tối đa (99)'],
    ['Latih Pemain (+1 Skill)', 'Train Player (+1 Skill)', 'Latih Pemain (+1 Kemahiran)', 'खिलाड़ी को प्रशिक्षित करें (+1 कौशल)', 'Sanayin ang Manlalaro (+1 Skill)', 'Huấn luyện Tuyển thủ (+1 Kỹ năng)'],
    ['Belum ada tim. Buat tim dulu!', 'No team yet. Create a team first!', 'Belum ada pasukan. Cipta pasukan dahulu!', 'अभी तक कोई टीम नहीं है। पहले टीम बनाएं!', 'Wala pang koponan. Gumawa muna ng koponan!', 'Chưa có đội. Hãy tạo đội trước!'],
    ['Belum ada pemain di tim.', 'No players on the team yet.', 'Belum ada pemain dalam pasukan.', 'टीम में अभी तक कोई खिलाड़ी नहीं है।', 'Wala pang mga manlalaro sa koponan.', 'Chưa có tuyển thủ nào trong đội.'],
    ['Batas latihan harian (1x/hari) sudah digunakan! Latihan berikutnya dibuka 00:00 London.', 'Daily training limit (1x/day) has been used! Next session opens at 00:00 London.', 'Had latihan harian (1x/hari) telah digunakan! Latihan seterusnya dibuka 00:00 London.', 'दैनिक प्रशिक्षण सीमा (1x/दिन) का उपयोग हो चुका है! अगला सत्र 00:00 लंदन को खुलेगा।', 'Nagamit na ang araw-araw na limitasyon sa pagsasanay (1x/araw)! Magbubukas ang susunod sa 00:00 London.', 'Đã dùng hết giới hạn tập hằng ngày (1 lần/ngày)! Lần tập tiếp theo mở lúc 00:00 London.'],
    ['Rating pemain sudah maksimal (99)!', 'Player rating is already maxed (99)!', 'Penilaian pemain sudah maksimum (99)!', 'खिलाड़ी की रेटिंग पहले से अधिकतम (99) है!', 'Nasa pinakamataas na (99) ang rating ng manlalaro!', 'Chỉ số tuyển thủ đã đạt tối đa (99)!'],

    // Shop Konsumsi & Daily HUD
    ['Shop Konsumsi & Manajemen Energi', 'Consumables & Energy Management Shop', 'Kedai Penggunaan & Pengurusan Tenaga', 'कंज्यूमेबल्स और ऊर्जा प्रबंधन शॉप', 'Tindahan ng Konsumo at Pamamahala ng Enerhiya', 'Cửa hàng Tiêu hao & Quản lý Năng lượng'],
    ['Semua item dibeli pakai Currency (Daily Sink) • Server Time London', 'All items purchased with Currency (Daily Sink) • London Server Time', 'Semua item dibeli menggunakan Currency (Daily Sink) • Masa Pelayan London', 'सभी आइटम करेंसी (दैनिक सिंक) से खरीदे जाते हैं • लंदन सर्वर समय', 'Lahat ng item ay binibili gamit ang Currency (Daily Sink) • Oras ng Server sa London', 'Mọi vật phẩm đều mua bằng Currency (Tiêu hao hằng ngày) • Giờ Máy chủ London'],
    ['Status Energi Klub', 'Club Energy Status', 'Status Tenaga Kelab', 'क्लब ऊर्जा स्थिति', 'Katayuan ng Enerhiya ng Club', 'Trạng thái Năng lượng Câu lạc bộ'],
    ['Energi Klub:', 'Club Energy:', 'Tenaga Kelab:', 'क्लब ऊर्जा:', 'Enerhiya ng Club:', 'Năng lượng Câu lạc bộ:'],
    ['Isi Inventory Saat Ini', 'Current Inventory', 'Isi Inventori Semasa', 'वर्तमान इन्वेंटरी', 'Kasalukuyang Imbentaryo', 'Túi đồ Hiện tại'],
    ['Inventory Konsumsi Kosong', 'Consumables Inventory Empty', 'Inventori Penggunaan Kosong', 'कंज्यूमेबल्स इन्वेंटरी खाली है', 'Walang Laman ang Imbentaryo ng Konsumo', 'Kho Tiêu hao Đang trống'],
    ['Beli makanan jadwal (150 C) atau Softdrink/Item Berat dengan Currency.', 'Buy scheduled meals (150 C) or Softdrinks/Heavy Items with Currency.', 'Beli makanan jadual (150 C) atau Minuman Ringan/Item Berat dengan Currency.', 'करेंसी से निर्धारित भोजन (150 C) या सॉफ्टड्रिंक/हेवी आइटम खरीदें।', 'Bumili ng nakatakdang pagkain (150 C) o Softdrink/Heavy Item gamit ang Currency.', 'Mua đồ ăn theo lịch (150 C) hoặc Nước ngọt/Đồ ăn nặng bằng Currency.'],
    ['Beli', 'Buy', 'Beli', 'खरीदें', 'Bumili', 'Mua'],
    ['Pakai', 'Use', 'Guna', 'उपयोग करें', 'Gamitin', 'Dùng'],
    ['Memproses...', 'Processing...', 'Memproses...', 'प्रोसेस हो रहा है...', 'Pinoproseso...', 'Đang xử lý...'],
    ['Memakai...', 'Using...', 'Menggunakan...', 'उपयोग हो रहा है...', 'Ginagamit...', 'Đang sử dụng...'],
    ['Sinkron Server', 'Sync Server', 'Segerak Pelayan', 'सर्वर सिंक', 'I-sync sa Server', 'Đồng bộ Máy chủ'],
    ['Buka Shop Konsumsi Lengkap →', 'Open Full Consumables Shop →', 'Buka Kedai Penggunaan Penuh →', 'पूर्ण कंज्यूमेबल्स शॉप खोलें →', 'Buksan ang Buong Tindahan ng Konsumo →', 'Mở Cửa hàng Tiêu hao Đầy đủ →'],
    ['Pembaruan & Jadwal Makan', 'Updates & Meal Schedule', 'Kemas Kini & Jadual Makan', 'अपडेट और भोजन समय', 'Mga Update at Iskedyul ng Pagkain', 'Cập nhật & Lịch Ăn uống'],
    ['Memuat status harian server...', 'Loading daily server status...', 'Memuatkan status harian pelayan...', 'दैनिक सर्वर स्थिति लोड हो रही है...', 'Nilo-load ang araw-araw na katayuan ng server...', 'Đang tải trạng thái hằng ngày từ máy chủ...'],
    ['JADWAL MAKAN AKTIF!', 'MEAL SCHEDULE ACTIVE!', 'JADUAL MAKAN AKTIF!', 'भोजन का समय सक्रिय!', 'AKTIBO NA ANG ORAS NG PAGKAIN!', 'ĐẾN GIỜ ĂN!'],
    ['Pengingat T-1 Jam Jadwal Makan', 'T-1 Hour Meal Reminder', 'Peringatan T-1 Jam Jadual Makan', 'भोजन समय से 1 घंटे पहले का रिमाइंडर', 'Paalala 1 Oras Bago ang Pagkain', 'Nhắc nhở Trước Giờ Ăn 1 Tiếng'],
    ['Jadwal Makan Harian (Server London)', 'Daily Meal Schedule (London Server)', 'Jadual Makan Harian (Pelayan London)', 'दैनिक भोजन समय (लंदन सर्वर)', 'Araw-araw na Iskedyul ng Pagkain (London Server)', 'Lịch Ăn uống Hằng ngày (Máy chủ London)'],
    ['Buff Energi & Loop Harian', 'Energy Buffs & Daily Loop', 'Buff Tenaga & Gelung Harian', 'ऊर्जा बफ़ और दैनिक लूप', 'Mga Buff ng Enerhiya at Araw-araw na Loop', 'Buff Năng lượng & Chu kỳ Hằng ngày'],
    ['Katalog Konsumsi & Inventory', 'Consumables Catalog & Inventory', 'Katalog Penggunaan & Inventori', 'कंज्यूमेबल्स कैटलॉग और इन्वेंटरी', 'Katalogo ng Konsumo at Imbentaryo', 'Danh mục Tiêu hao & Túi đồ'],
    ['Semua (6)', 'All (6)', 'Semua (6)', 'सभी (6)', 'Lahat (6)', 'Tất cả (6)'],
    ['Makanan Jadwal (4)', 'Scheduled Meals (4)', 'Makanan Jadual (4)', 'निर्धारित भोजन (4)', 'Nakatakdang Pagkain (4)', 'Đồ ăn Theo lịch (4)'],
    ['Buff Energi (2)', 'Energy Buffs (2)', 'Buff Tenaga (2)', 'ऊर्जा बफ़ (2)', 'Mga Buff ng Enerhiya (2)', 'Buff Năng lượng (2)'],
    ['Memuat katalog Shop Konsumsi...', 'Loading Consumables Shop catalog...', 'Memuatkan katalog Kedai Penggunaan...', 'कंज्यूमेबल्स शॉप कैटलॉग लोड हो रहा है...', 'Nilo-load ang katalogo ng Tindahan ng Konsumo...', 'Đang tải danh mục Cửa hàng Tiêu hao...'],
    ['Log Energi, Makan & Sink Harian', 'Daily Energy, Meal & Sink Log', 'Log Tenaga, Makan & Sink Harian', 'दैनिक ऊर्जा, भोजन और सिंक लॉग', 'Araw-araw na Tala ng Enerhiya, Pagkain at Sink', 'Nhật ký Năng lượng, Ăn uống & Tiêu hao Hằng ngày'],
    ['Memuat log aktivitas harian...', 'Loading daily activity logs...', 'Memuatkan log aktiviti harian...', 'दैनिक गतिविधि लॉग लोड हो रहे हैं...', 'Nilo-load ang mga tala ng araw-araw na aktibidad...', 'Đang tải nhật ký hoạt động hằng ngày...'],
    ['TIDAK ADA BUFF', 'NO ACTIVE BUFF', 'TIADA BUFF', 'कोई बफ़ नहीं', 'WALANG BUFF', 'KHÔNG CÓ BUFF'],
    ['Belum ada buff aktif. Gunakan Softdrink (6j) atau Item Berat (12j) untuk menahan drain energi.', 'No active buffs. Use Softdrink (6h) or Heavy Item (12h) to pause energy drain.', 'Belum ada buff aktif. Gunakan Minuman Ringan (6j) atau Item Berat (12j) untuk menahan susut tenaga.', 'कोई सक्रिय बफ़ नहीं। ऊर्जा घटने को रोकने के लिए सॉफ्टड्रिंक (6घं) या हेवी आइटम (12घं) का उपयोग करें।', 'Walang aktibong buff. Gumamit ng Softdrink (6o) o Heavy Item (12o) upang pigilan ang pagbawas ng enerhiya.', 'Chưa có buff kích hoạt. Dùng Nước ngọt (6g) hoặc Đồ ăn nặng (12g) để chặn tụt năng lượng.'],
    ['0% / jam (Dilindungi Buff)', '0% / hr (Buff Protected)', '0% / jam (Dilindungi Buff)', '0% / घंटा (बफ़ सुरक्षित)', '0% / oras (Protektado ng Buff)', '0% / giờ (Được Buff bảo vệ)'],
    ['WAKTUNYA MAKAN', 'MEAL TIME', 'MASA MAKAN', 'भोजन का समय', 'ORAS NA NG PAGKAIN', 'ĐẾN GIỜ ĂN'],
    ['PENGINGAT T-1 JAM', 'T-1 HOUR REMINDER', 'PERINGATAN T-1 JAM', '1 घंटे पहले का रिमाइंडर', 'PAALALA 1 ORAS BAGO', 'NHẮC TRƯỚC 1 GIỜ'],
    ['TERLEWAT (-15% E)', 'MISSED (-15% E)', 'TERLEPAS (-15% T)', 'छूट गया (-15% ऊर्जा)', 'NAKALIGTAAN (-15% E)', 'ĐÃ BỎ LỠ (-15% E)'],
    ['Sudah diberi makan', 'Already fed', 'Sudah diberi makan', 'खिलाया जा चुका है', 'Napakain na', 'Đã cho ăn'],
    ['Tidak ada item pada kategori ini.', 'No items in this category.', 'Tiada item dalam kategori ini.', 'इस श्रेणी में कोई आइटम नहीं।', 'Walang mga item sa kategoryang ito.', 'Không có vật phẩm nào trong danh mục này.'],
    ['Belum ada catatan aktivitas harian.', 'No daily activity records yet.', 'Belum ada rekod aktiviti harian.', 'अभी तक कोई दैनिक गतिविधि रिकॉर्ड नहीं है।', 'Wala pang mga tala ng araw-araw na aktibidad.', 'Chưa có nhật ký hoạt động hằng ngày.'],
    ['Harga:', 'Price:', 'Harga:', 'कीमत:', 'Presyo:', 'Giá:'],
    ['Stok Anda:', 'Your Stock:', 'Stok Anda:', 'आपका स्टॉक:', 'Iyong Stock:', 'Kho của bạn:'],
    ['Belum (0/1)', 'Not yet (0/1)', 'Belum (0/1)', 'अभी नहीं (0/1)', 'Hindi pa (0/1)', 'Chưa xong (0/1)'],
    ['Selesai (1/1)', 'Done (1/1)', 'Selesai (1/1)', 'पूर्ण (1/1)', 'Tapos na (1/1)', 'Hoàn thành (1/1)'],
    ['Latihan hari ini selesai (+1 Skill)', 'Today\'s training completed (+1 Skill)', 'Latihan hari ini selesai (+1 Kemahiran)', 'आज का प्रशिक्षण पूरा हुआ (+1 कौशल)', 'Tapos na ang pagsasanay ngayon (+1 Skill)', 'Đã xong buổi tập hôm nay (+1 Kỹ năng)'],
    ['Latihan harian belum dilakukan (risiko -1 skill jika lewat hari)', 'Daily training not done yet (-1 skill risk if day ends)', 'Latihan harian belum dibuat (risiko -1 kemahiran jika lewat hari)', 'दैनिक प्रशिक्षण अभी नहीं हुआ (दिन बीतने पर -1 कौशल का जोखिम)', 'Hindi pa tapos ang araw-araw na pagsasanay (panganib na -1 skill kapag lumipas ang araw)', 'Chưa luyện tập hôm nay (nguy cơ -1 kỹ năng nếu qua ngày)'],

    // Ad Gate
    ['Gerbang Sponsor Wajib', 'Mandatory Sponsor Gate', 'Gerbang Penaja Wajib', 'अनिवार्य प्रायोजक गेट', 'Kinakailangang Sponsor Gate', 'Cổng Tài trợ Bắt buộc'],
    ['Tonton iklan sebentar untuk memulai', 'Watch a short ad to begin', 'Tonton iklan sebentar untuk bermula', 'शुरू करने के लिए एक छोटा विज्ञापन देखें', 'Manood sandali ng patalastas upang magsimula', 'Xem quảng cáo ngắn để bắt đầu'],
    ['Menunggu penayangan iklan...', 'Waiting for ad display...', 'Menunggu paparan iklan...', 'विज्ञापन चलने की प्रतीक्षा है...', 'Naghihintay sa pagpapakita ng patalastas...', 'Đang chờ hiển thị quảng cáo...'],
    ['Waktu tunggu selesai! Silakan klik Lanjut.', 'Wait time complete! Please click Continue.', 'Masa menunggu tamat! Sila klik Teruskan.', 'प्रतीक्षा समय पूरा हुआ! कृपया आगे बढ़ें पर क्लिक करें।', 'Tapos na ang paghihintay! Paki-click ang Magpatuloy.', 'Đã hết thời gian chờ! Vui lòng nhấn Tiếp tục.'],
    ['SIAP LANJUT', 'READY TO CONTINUE', 'SEDIA TERUSKAN', 'आगे बढ़ने के लिए तैयार', 'HANDA NANG MAGPATULOY', 'SẴN SÀNG TIẾP TỤC'],
    ['Batal', 'Cancel', 'Batal', 'रद्द करें', 'Kanselahin', 'Hủy'],

    // Transfer Page
    ['Pasar Pemain Global', 'Global Player Market', 'Pasaran Pemain Global', 'ग्लोबल खिलाड़ी मार्केट', 'Pandaigdigang Merkado ng Manlalaro', 'Thị trường Tuyển thủ Toàn cầu'],
    ['Beli Pemain', 'Buy Players', 'Beli Pemain', 'खिलाड़ी खरीदें', 'Bumili ng Manlalaro', 'Mua Tuyển thủ'],
    ['Jual Pemain Saya', 'Sell My Players', 'Jual Pemain Saya', 'मेरे खिलाड़ी बेचें', 'Ibenta ang Aking Manlalaro', 'Bán Tuyển thủ của Tôi'],
    ['Jual Pemain', 'Sell Player', 'Jual Pemain', 'खिलाड़ी बेचें', 'Ibenta ang Manlalaro', 'Bán Tuyển thủ'],
    ['Riwayat Transfer Klub', 'Club Transfer History', 'Sejarah Pemindahan Kelab', 'क्लब ट्रांसफर इतिहास', 'Kasaysayan ng Paglipat ng Club', 'Lịch sử Chuyển nhượng Câu lạc bộ'],
    ['Semua Posisi', 'All Positions', 'Semua Posisi', 'सभी पोज़िशन', 'Lahat ng Posisyon', 'Tất cả Vị trí'],
    ['Semua Harga', 'All Prices', 'Semua Harga', 'सभी कीमतें', 'Lahat ng Presyo', 'Mọi mức giá'],
    ['Pemain Tersedia di Market', 'Players Available on Market', 'Pemain Tersedia di Pasaran', 'मार्केट में उपलब्ध खिलाड़ी', 'Mga Manlalarong Mabibili sa Merkado', 'Tuyển thủ Đang bán trên Thị trường'],
    ['Pemain ini tersedia untuk dibeli. Harga bisa berubah sewaktu-waktu!', 'These players are available to buy. Prices may change at any time!', 'Pemain ini tersedia untuk dibeli. Harga boleh berubah bila-bila masa!', 'ये खिलाड़ी खरीदने के लिए उपलब्ध हैं। कीमतें कभी भी बदल सकती हैं!', 'Ang mga manlalarong ito ay maaaring bilhin. Maaaring magbago ang presyo anumang oras!', 'Các tuyển thủ này đang được rao bán. Giá có thể thay đổi bất cứ lúc nào!'],
    ['Memuat aturan pajak & biaya listing pasar dari economy.config.json...', 'Loading market tax & listing fee rules...', 'Memuatkan peraturan cukai & yuran penyenaraian...', 'मार्केट टैक्स और लिस्टिंग शुल्क नियम लोड हो रहे हैं...', 'Nilo-load ang mga panuntunan sa buwis at listing fee...', 'Đang tải quy tắc thuế & phí niêm yết...'],
    ['Tidak ada pemain yang sesuai filter.', 'No players match your filter.', 'Tiada pemain yang sepadan dengan penapis.', 'आपके फ़िल्टर से कोई खिलाड़ी मेल नहीं खाता।', 'Walang manlalarong tumutugma sa filter.', 'Không có tuyển thủ nào khớp bộ lọc.'],
    ['Tim Anda belum memiliki pemain. Beli di Market terlebih dahulu!', 'Your team has no players yet. Buy on the Market first!', 'Pasukan anda belum mempunyai pemain. Beli di Pasaran dahulu!', 'आपकी टीम में अभी तक कोई खिलाड़ी नहीं है। पहले मार्केट से खरीदें!', 'Wala pang manlalaro ang iyong koponan. Bumili muna sa Merkado!', 'Đội của bạn chưa có tuyển thủ. Hãy mua trên Thị trường trước!'],
    ['Belum ada riwayat transfer resmi di musim ini.', 'No official transfer history this season yet.', 'Belum ada sejarah pemindahan rasmi musim ini.', 'इस सीज़न में अभी तक कोई आधिकारिक ट्रांसफर इतिहास नहीं है।', 'Wala pang opisyal na kasaysayan ng paglipat ngayong season.', 'Chưa có lịch sử chuyển nhượng chính thức mùa này.'],
    ['Riwayat akan muncul otomatis setelah Anda membeli atau menjual pemain.', 'History appears automatically after you buy or sell a player.', 'Sejarah akan muncul secara automatik selepas anda membeli atau menjual pemain.', 'आपके खिलाड़ी खरीदने या बेचने के बाद इतिहास स्वतः दिखाई देगा।', 'Awtomatikong lalabas ang kasaysayan pagkatapos mong bumili o magbenta ng manlalaro.', 'Lịch sử sẽ tự động hiển thị sau khi bạn mua hoặc bán tuyển thủ.'],

    // Akademi Muda Page
    ['Kembangkan bakat-bakat baru untuk tim Anda', 'Develop new talents for your team', 'Bangunkan bakat baharu untuk pasukan anda', 'अपनी टीम के लिए नई प्रतिभाएं विकसित करें', 'Linangin ang mga bagong talento para sa iyong koponan', 'Phát triển tài năng trẻ cho đội của bạn'],
    ['Scout Pemain', 'Scout Players', 'Cari Bakat Pemain', 'खिलाड़ी स्काउट करें', 'Mag-scout ng Manlalaro', 'Tìm kiếm Tuyển thủ'],
    ['Upgrade Akademi', 'Upgrade Academy', 'Naik Taraf Akademi', 'अकादमी अपग्रेड करें', 'I-upgrade ang Akademya', 'Nâng cấp Học viện'],
    ['Riwayat Rekrut', 'Recruitment History', 'Sejarah Pengambilan', 'भर्ती इतिहास', 'Kasaysayan ng Pag-recruit', 'Lịch sử Chiêu mộ'],
    ['Scout Pemain Muda', 'Scout Youth Player', 'Cari Bakat Pemain Muda', 'युवा खिलाड़ी स्काउट करें', 'Mag-scout ng Batang Manlalaro', 'Tìm kiếm Tuyển thủ Trẻ'],
    ['Cari bakat tersembunyi dengan potensi tinggi. Semakin tinggi level akademi, semakin bagus pemain yang ditemukan.', 'Discover hidden high-potential talents. Higher academy levels yield better players.', 'Cari bakat tersembunyi berpotensi tinggi. Semakin tinggi tahap akademi, semakin bagus pemain ditemui.', 'उच्च क्षमता वाली छिपी प्रतिभा खोजें। अकादमी का स्तर जितना ऊँचा होगा, उतने बेहतर खिलाड़ी मिलेंगे।', 'Humanap ng mga nakatagong talento na may mataas na potensyal. Mas mataas ang antas ng akademya, mas magagaling na manlalaro ang makikita.', 'Tìm kiếm tài năng ẩn có tiềm năng cao. Cấp học viện càng cao, tuyển thủ tìm được càng chất lượng.'],
    ['Level Akademi', 'Academy Level', 'Tahap Akademi', 'अकादमी स्तर', 'Antas ng Akademya', 'Cấp Học viện'],
    ['Biaya Scout', 'Scout Cost', 'Kos Carian Bakat', 'स्काउट लागत', 'Gastos sa Pag-scout', 'Chi phí Tìm kiếm'],
    ['SCOUT SEKARANG!', 'SCOUT NOW!', 'CARI BAKAT SEKARANG!', 'अभी स्काउट करें!', 'MAG-SCOUT NGAYON!', 'TÌM KIẾM NGAY!'],
    ['Tingkatkan level akademi untuk mendapatkan pemain dengan potensi lebih tinggi.', 'Upgrade academy level to recruit players with higher potential.', 'Tingkatkan tahap akademi untuk mendapatkan pemain berpotensi lebih tinggi.', 'उच्च क्षमता वाले खिलाड़ी पाने के लिए अकादमी का स्तर बढ़ाएं।', 'I-upgrade ang antas ng akademya upang makakuha ng mga manlalarong may mas mataas na potensyal.', 'Nâng cấp học viện để chiêu mộ tuyển thủ có tiềm năng cao hơn.'],
    ['Level Akademi:', 'Academy Level:', 'Tahap Akademi:', 'अकादमी स्तर:', 'Antas ng Akademya:', 'Cấp Học viện:'],
    ['Kualitas:', 'Quality:', 'Kualiti:', 'गुणवत्ता:', 'Kalidad:', 'Chất lượng:'],
    ['Biaya Upgrade:', 'Upgrade Cost:', 'Kos Naik Taraf:', 'अपग्रेड लागत:', 'Gastos sa Pag-upgrade:', 'Chi phí Nâng cấp:'],
    ['Upgrade ke Level Berikutnya', 'Upgrade to Next Level', 'Naik Taraf ke Tahap Seterusnya', 'अगले स्तर पर अपग्रेड करें', 'I-upgrade sa Susunod na Antas', 'Nâng cấp lên Cấp tiếp theo'],
    ['Daftar pemain yang pernah di-recruit dari akademi.', 'List of players recruited from the academy.', 'Senarai pemain yang pernah direkrut dari akademi.', 'अकादमी से भर्ती किए गए खिलाड़ियों की सूची।', 'Listahan ng mga manlalarong na-recruit mula sa akademya.', 'Danh sách tuyển thủ từng chiêu mộ từ học viện.'],
    ['Belum ada riwayat rekrutmen.', 'No recruitment history yet.', 'Belum ada sejarah pengambilan.', 'अभी तक कोई भर्ती इतिहास नहीं है।', 'Wala pang kasaysayan ng pag-recruit.', 'Chưa có lịch sử chiêu mộ.'],
    ['Belum ada pemain yang di-scout. Klik tombol di atas untuk mulai!', 'No players scouted yet. Click the button above to start!', 'Belum ada pemain dicari. Klik butang di atas untuk bermula!', 'अभी तक कोई खिलाड़ी स्काउट नहीं किया गया। शुरू करने के लिए ऊपर दिए गए बटन पर क्लिक करें!', 'Wala pang na-scout na manlalaro. I-click ang button sa itaas upang magsimula!', 'Chưa có tuyển thủ nào được tìm kiếm. Nhấn nút phía trên để bắt đầu!'],
    ['LEVEL SEKARANG', 'CURRENT LEVEL', 'TAHAP SEMASA', 'वर्तमान स्तर', 'KASALUKUYANG ANTAS', 'CẤP HIỆN TẠI'],
    ['Terkunci', 'Locked', 'Dikunci', 'लॉक', 'Naka-lock', 'Đã khóa'],
    ['Akademi sudah level maksimal!', 'Academy is already at max level!', 'Akademi sudah tahap maksimum!', 'अकादमी पहले से अधिकतम स्तर पर है!', 'Nasa pinakamataas na antas na ang akademya!', 'Học viện đã đạt cấp tối đa!'],

    // Kantor Page
    ['Kantor Pusat & Manajemen', 'Headquarters & Management', 'Ibu Pejabat & Pengurusan', 'मुख्यालय और प्रबंधन', 'Punong Opisina at Pamamahala', 'Trụ sở Chính & Quản lý'],
    ['Atur Keuangan & Sponsorship', 'Manage Finances & Sponsorships', 'Urus Kewangan & Penajaan', 'वित्त और प्रायोजन प्रबंधित करें', 'Pamahalaan ang Pananalapi at Sponsorship', 'Quản lý Tài chính & Tài trợ'],
    ['Keuangan', 'Finances', 'Kewangan', 'वित्त', 'Pananalapi', 'Tài chính'],
    ['Sponsor', 'Sponsors', 'Penaja', 'प्रायोजक', 'Mga Sponsor', 'Nhà tài trợ'],
    ['Fasilitas', 'Facilities', 'Kemudahan', 'सुविधाएं', 'Mga Pasilidad', 'Cơ sở vật chất'],
    ['Ringkasan Keuangan Mingguan', 'Weekly Financial Summary', 'Ringkasan Kewangan Mingguan', 'साप्ताहिक वित्तीय सारांश', 'Lingguhang Buod ng Pananalapi', 'Tổng kết Tài chính Hằng tuần'],
    ['Pemasukan / Minggu', 'Income / Week', 'Pendapatan / Minggu', 'आय / सप्ताह', 'Kita / Linggo', 'Thu nhập / Tuần'],
    ['Pengeluaran / Minggu', 'Expenses / Week', 'Perbelanjaan / Minggu', 'खर्च / सप्ताह', 'Gastos / Linggo', 'Chi tiêu / Tuần'],
    ['Profit Bersih', 'Net Profit', 'Keuntungan Bersih', 'शुद्ध लाभ', 'Malinis na Kita', 'Lợi nhuận Ròng'],
    ['Klaim Pendapatan Mingguan', 'Claim Weekly Income', 'Tuntut Pendapatan Mingguan', 'साप्ताहिक आय का दावा करें', 'Kunin ang Lingguhang Kita', 'Nhận Thu nhập Hằng tuần'],
    ['Klaim pendapatan dari sponsor dan kurangi biaya operasional tim.', 'Claim sponsor income and deduct team operating expenses.', 'Tuntut pendapatan penaja dan tolak kos operasi pasukan.', 'स्पॉन्सर आय का दावा करें और टीम संचालन खर्च घटाएं।', 'Kunin ang kita mula sa sponsor at ibawas ang gastusin ng koponan.', 'Nhận thu nhập từ nhà tài trợ và trừ chi phí vận hành đội.'],
    ['Manajemen Sponsor', 'Sponsor Management', 'Pengurusan Penaja', 'प्रायोजक प्रबंधन', 'Pamamahala ng Sponsor', 'Quản lý Nhà tài trợ'],
    ['Tanda tangani sponsor untuk meningkatkan pemasukan mingguan.', 'Sign sponsors to boost your weekly income.', 'Tandatangani penaja untuk meningkatkan pendapatan mingguan.', 'साप्ताहिक आय बढ़ाने के लिए स्पॉन्सर से करार करें।', 'Pumirma ng mga sponsor upang madagdagan ang lingguhang kita.', 'Ký hợp đồng tài trợ để tăng thu nhập hằng tuần.'],
    ['Slot Sponsor Aktif:', 'Active Sponsor Slots:', 'Slot Penaja Aktif:', 'सक्रिय प्रायोजक स्लॉट:', 'Mga Aktibong Slot ng Sponsor:', 'Số Nhà tài trợ Đang hoạt động:'],
    ['Sponsor Aktif', 'Active Sponsors', 'Penaja Aktif', 'सक्रिय प्रायोजक', 'Mga Aktibong Sponsor', 'Nhà tài trợ Hiện tại'],
    ['Sponsor Tersedia', 'Available Sponsors', 'Penaja Tersedia', 'उपलब्ध प्रायोजक', 'Mga Magagamit na Sponsor', 'Nhà tài trợ Khả dụng'],
    ['Upgrade Fasilitas Kantor', 'Upgrade Office Facilities', 'Naik Taraf Kemudahan Pejabat', 'कार्यालय सुविधाएं अपग्रेड करें', 'I-upgrade ang mga Pasilidad ng Opisina', 'Nâng cấp Văn phòng'],
    ['Upgrade kantor untuk membuka slot sponsor lebih banyak.', 'Upgrade your office to unlock more sponsor slots.', 'Naik taraf pejabat untuk membuka lebih banyak slot penaja.', 'अधिक स्पॉन्सर स्लॉट अनलॉक करने के लिए कार्यालय अपग्रेड करें।', 'I-upgrade ang opisina upang magbukas ng mas maraming slot ng sponsor.', 'Nâng cấp văn phòng để mở thêm nhiều suất tài trợ.'],
    ['Upgrade Sekarang', 'Upgrade Now', 'Naik Taraf Sekarang', 'अभी अपग्रेड करें', 'I-upgrade Ngayon', 'Nâng cấp Ngay'],
    ['Ruko Sederhana', 'Simple Shophouse', 'Rumah Kedai Ringkas', 'साधारण दुकान-कार्यालय', 'Simpleng Tindahan-Opisina', 'Văn phòng Nhỏ'],
    ['Gedung Bertingkat', 'Multi-story Building', 'Bangunan Bertingkat', 'बहुमंजिला इमारत', 'Mataas na Gusali', 'Tòa nhà Nhiều tầng'],
    ['Kantor Mewah', 'Luxury Office', 'Pejabat Mewah', 'लक्ज़री कार्यालय', 'Marangyang Opisina', 'Văn phòng Cao cấp'],
    ['Markas Esports', 'Esports Headquarters', 'Markas Esports', 'ईस्पोर्ट्स मुख्यालय', 'Punong-tanggapan ng Esports', 'Đại bản doanh Esports'],
    ['Semua sponsor telah diambil!', 'All sponsors have been signed!', 'Semua penaja telah diambil!', 'सभी प्रायोजक ले लिए गए हैं!', 'Lahat ng sponsor ay nakuha na!', 'Tất cả nhà tài trợ đã được ký!'],
    ['Belum ada sponsor aktif.', 'No active sponsors yet.', 'Belum ada penaja aktif.', 'अभी कोई सक्रिय प्रायोजक नहीं।', 'Wala pang aktibong sponsor.', 'Chưa có nhà tài trợ nào.'],
    ['Tanda Tangani', 'Sign Contract', 'Tandatangani', 'अनुबंध करें', 'Pumirma', 'Ký hợp đồng'],
    ['Popularitas Kurang', 'Insufficient Popularity', 'Populariti Tidak Mencukupi', 'अपर्याप्त लोकप्रियता', 'Kulang sa Popularidad', 'Chưa đủ Độ nổi tiếng'],
    ['Batalkan', 'Cancel Contract', 'Batalkan', 'रद्द करें', 'Kanselahin', 'Hủy hợp đồng'],
    ['Level Maksimum', 'Max Level', 'Tahap Maksimum', 'अधिकतम स्तर', 'Pinakamataas na Antas', 'Cấp Tối đa'],
    ['MAKSIMUM', 'MAXIMUM', 'MAKSIMUM', 'अधिकतम', 'PINAKAMATAAS', 'TỐI ĐA'],

    // Tim Teknis Page
    ['Tim Teknis & Support', 'Technical & Support Staff', 'Staf Teknikal & Sokongan', 'तकनीकी और सहायता स्टाफ', 'Teknikal at Suportang Staff', 'Đội ngũ Kỹ thuật & Hỗ trợ'],
    ['Rekrut Staff Profesional', 'Recruit Professional Staff', 'Rekrut Staf Profesional', 'पेशेवर स्टाफ भर्ती करें', 'Mag-recruit ng Propesyonal na Staff', 'Tuyển dụng Nhân sự Chuyên nghiệp'],
    ['Daftar Staff Tersedia', 'Available Staff List', 'Senarai Staf Tersedia', 'उपलब्ध स्टाफ सूची', 'Listahan ng Magagamit na Staff', 'Danh sách Nhân sự Khả dụng'],
    ['Rekrut staff untuk memberikan bonus pasif kepada tim dan pemain. Setiap staff memiliki level yang bisa di-upgrade.', 'Recruit staff to grant passive bonuses to your team and players. Each staff member can be upgraded.', 'Rekrut staf untuk memberikan bonus pasif kepada pasukan dan pemain. Setiap staf mempunyai tahap yang boleh dinaik taraf.', 'अपनी टीम और खिलाड़ियों को निष्क्रिय बोनस देने के लिए स्टाफ की भर्ती करें। प्रत्येक स्टाफ को अपग्रेड किया जा सकता है।', 'Mag-recruit ng staff upang magbigay ng passive bonus sa koponan at manlalaro. Maaaring i-upgrade ang bawat staff.', 'Tuyển dụng nhân sự để tăng chỉ số bị động cho đội và tuyển thủ. Mỗi nhân sự đều có thể nâng cấp.'],
    ['Memuat staff...', 'Loading staff...', 'Memuatkan staf...', 'स्टाफ लोड हो रहा है...', 'Nilo-load ang staff...', 'Đang tải danh sách nhân sự...'],
    ['Efek Bonus Aktif', 'Active Bonus Effects', 'Kesan Bonus Aktif', 'सक्रिय बोनस प्रभाव', 'Mga Aktibong Bonus na Epekto', 'Hiệu ứng Cộng thêm Đang kích hoạt'],
    ['Belum ada staff yang direkrut. Rekrut staff untuk mendapatkan bonus!', 'No staff recruited yet. Recruit staff to get bonuses!', 'Belum ada staf direkrut. Rekrut staf untuk dapatkan bonus!', 'अभी कोई स्टाफ भर्ती नहीं हुआ। बोनस पाने के लिए स्टाफ भर्ती करें!', 'Wala pang na-recruit na staff. Mag-recruit upang makakuha ng bonus!', 'Chưa tuyển nhân sự nào. Hãy tuyển nhân sự để nhận thưởng!'],
    ['Belum Direkrut', 'Not Recruited', 'Belum Direkrut', 'भर्ती नहीं हुआ', 'Hindi Pa Na-recruit', 'Chưa Tuyển'],
    ['Coba Lagi', 'Try Again', 'Cuba Lagi', 'पुनः प्रयास करें', 'Subukan Muli', 'Thử lại'],
    ['Head Coach (Pelatih)', 'Head Coach', 'Ketua Jurulatih', 'हेड कोच', 'Punong Coach', 'Huấn luyện viên Trưởng'],
    ['Meningkatkan Moral Tim', 'Increases Team Moral', 'Meningkatkan Moral Pasukan', 'टीम का मनोबल बढ़ाता है', 'Pinapataas ang Moral ng Koponan', 'Tăng Tinh thần Đội'],
    ['Physiotherapist (Dokter Tim)', 'Physiotherapist (Team Doctor)', 'Ahli Fisioterapi (Doktor Pasukan)', 'फिजियोथेरेपिस्ट (टीम डॉक्टर)', 'Physiotherapist (Doktor ng Koponan)', 'Chuyên viên Vật lý trị liệu'],
    ['Data Analyst (Analis)', 'Data Analyst', 'Penganalisis Data', 'डेटा विश्लेषक', 'Tagasuri ng Datos', 'Chuyên viên Phân tích Dữ liệu'],
    ['Meningkatkan XP Pertandingan', 'Increases Match XP', 'Meningkatkan XP Perlawanan', 'मैच XP बढ़ाता है', 'Pinapataas ang Match XP', 'Tăng Kinh nghiệm Trận đấu'],
    ['Team Manager', 'Team Manager', 'Pengurus Pasukan', 'टीम मैनेजर', 'Manager ng Koponan', 'Quản lý Đội'],

    // Stadion Page
    ['Manajemen Stadion', 'Stadium Management', 'Pengurusan Stadium', 'स्टेडियम प्रबंधन', 'Pamamahala ng Estadyum', 'Quản lý Sân vận động'],
    ['Upgrade Infrastruktur Klub', 'Upgrade Club Infrastructure', 'Naik Taraf Infrastruktur Kelab', 'क्लब इंफ्रास्ट्रक्चर अपग्रेड करें', 'I-upgrade ang Imprastraktura ng Club', 'Nâng cấp Hạ tầng Câu lạc bộ'],
    ['Overview', 'Overview', 'Gambaran Keseluruhan', 'अवलोकन', 'Pangkalahatang-ideya', 'Tổng quan'],
    ['Upgrade Stadion', 'Upgrade Stadium', 'Naik Taraf Stadium', 'स्टेडियम अपग्रेड करें', 'I-upgrade ang Estadyum', 'Nâng cấp Sân vận động'],
    ['Pendapatan Tiket', 'Ticket Revenue', 'Pendapatan Tiket', 'टिकट राजस्व', 'Kita sa Tiket', 'Doanh thu Vé'],
    ['Stadion Klub', 'Club Stadium', 'Stadium Kelab', 'क्लब स्टेडियम', 'Estadyum ng Club', 'Sân vận động Câu lạc bộ'],
    ['Kapasitas', 'Capacity', 'Kapasiti', 'क्षमता', 'Kapasidad', 'Sức chứa'],
    ['Harga Tiket', 'Ticket Price', 'Harga Tiket', 'टिकट मूल्य', 'Presyo ng Tiket', 'Giá vé'],
    ['Tingkatkan level stadion untuk menambah kapasitas dan pendapatan tiket.', 'Upgrade your stadium level to increase capacity and ticket revenue.', 'Tingkatkan tahap stadium untuk menambah kapasiti dan pendapatan tiket.', 'क्षमता और टिकट राजस्व बढ़ाने के लिए स्टेडियम का स्तर बढ़ाएं।', 'I-upgrade ang antas ng estadyum upang madagdagan ang kapasidad at kita sa tiket.', 'Nâng cấp sân vận động để tăng sức chứa và doanh thu bán vé.'],
    ['Klaim Pendapatan Tiket', 'Claim Ticket Revenue', 'Tuntut Pendapatan Tiket', 'टिकट राजस्व का दावा करें', 'Kunin ang Kita sa Tiket', 'Nhận Doanh thu Vé'],
    ['Klaim pendapatan tiket dari pertandingan kandang.', 'Claim ticket revenue from home matches.', 'Tuntut pendapatan tiket daripada perlawanan tuan rumah.', 'होम मैचों से टिकट राजस्व का दावा करें।', 'Kunin ang kita sa tiket mula sa mga home match.', 'Nhận doanh thu bán vé từ các trận sân nhà.'],
    ['Pendapatan Tertunda', 'Pending Revenue', 'Pendapatan Tertunda', 'लंबित राजस्व', 'Nakabinbing Kita', 'Doanh thu Chờ nhận'],
    ['Total Match Kandang', 'Total Home Matches', 'Jumlah Perlawanan Tuan Rumah', 'कुल होम मैच', 'Kabuuang Home Match', 'Tổng số Trận Sân nhà'],
    ['Total Pendapatan', 'Total Revenue', 'Jumlah Pendapatan', 'कुल राजस्व', 'Kabuuang Kita', 'Tổng Doanh thu'],
    ['Gaming House Sederhana', 'Simple Gaming House', 'Rumah Permainan Ringkas', 'साधारण गेमिंग हाउस', 'Simpleng Gaming House', 'Gaming House Cơ bản'],
    ['Arena Esport', 'Esports Arena', 'Arena Esports', 'ईस्पोर्ट्स एरीना', 'Esports Arena', 'Đấu trường Esports'],
    ['Stadion Nasional', 'National Stadium', 'Stadium Kebangsaan', 'राष्ट्रीय स्टेडियम', 'Pambansang Estadyum', 'Sân vận động Quốc gia'],
    ['Super Arena', 'Super Arena', 'Super Arena', 'सुपर एरीना', 'Super Arena', 'Siêu Đấu trường'],
    ['Sudah Dimiliki', 'Owned', 'Sudah Dimiliki', 'स्वामित्व में', 'Pag-aari Na', 'Đã sở hữu'],
    ['Saat Ini', 'Current', 'Semasa', 'वर्तमान', 'Kasalukuyan', 'Hiện tại'],

    // Prediksi Page
    ['Liga Prediksi Musim 28', 'Prediction League Season 28', 'Liga Ramalan Musim 28', 'भविष्यवाणी लीग सीज़न 28', 'Liga ng Hula Season 28', 'Giải Dự đoán Mùa 28'],
    ['Kompetisi', 'Competition', 'Pertandingan', 'प्रतियोगिता', 'Kumpetisyon', 'Giải đấu'],
    ['Papan Peringkat', 'Leaderboard', 'Papan Kedudukan', 'लीडरबोर्ड', 'Leaderboard', 'Bảng Xếp hạng'],
    ['Laga Unggulan Hari Ini', 'Featured Match Today', 'Perlawanan Pilihan Hari Ini', 'आज का मुख्य मैच', 'Tampok na Laban Ngayon', 'Trận đấu Tâm điểm Hôm nay'],
    ['Semua Pertandingan Musim Ini', 'All Matches This Season', 'Semua Perlawanan Musim Ini', 'इस सीज़न के सभी मैच', 'Lahat ng Laban Ngayong Season', 'Tất cả Trận đấu Mùa này'],
    ['Memuat pertandingan...', 'Loading matches...', 'Memuatkan perlawanan...', 'मैच लोड हो रहे हैं...', 'Nilo-load ang mga laban...', 'Đang tải trận đấu...'],
    ['Prediksi skor pertandingan untuk dapat poin!', 'Predict match scores to earn points!', 'Ramal skor perlawanan untuk dapatkan mata!', 'अंक अर्जित करने के लिए मैच स्कोर का अनुमान लगाएं!', 'Hulaan ang iskor ng laban upang makakuha ng puntos!', 'Dự đoán tỷ số trận đấu để tích điểm!'],
    ['Papan Peringkat Musim (Top 50)', 'Season Leaderboard (Top 50)', 'Papan Kedudukan Musim (Top 50)', 'सीज़न लीडरबोर्ड (शीर्ष 50)', 'Leaderboard ng Season (Top 50)', 'Bảng Xếp hạng Mùa giải (Top 50)'],
    ['Memuat leaderboard...', 'Loading leaderboard...', 'Memuatkan papan kedudukan...', 'लीडरबोर्ड लोड हो रहा है...', 'Nilo-load ang leaderboard...', 'Đang tải bảng xếp hạng...'],
    ['Belum ada data pertandingan.', 'No match data yet.', 'Belum ada data perlawanan.', 'अभी कोई मैच डेटा नहीं है।', 'Wala pang datos ng laban.', 'Chưa có dữ liệu trận đấu.'],
    ['Tidak ada laga unggulan hari ini.', 'No featured matches today.', 'Tiada perlawanan pilihan hari ini.', 'आज कोई मुख्य मैच नहीं है।', 'Walang tampok na laban ngayon.', 'Không có trận cầu tâm điểm hôm nay.'],
    ['Belum ada data peringkat. Jadilah yang pertama!', 'No ranking data yet. Be the first!', 'Belum ada data kedudukan. Jadilah yang pertama!', 'अभी कोई रैंकिंग डेटा नहीं है। पहले बनें!', 'Wala pang datos ng ranggo. Maging una!', 'Chưa có dữ liệu xếp hạng. Hãy là người đầu tiên!'],
    ['Prediksi', 'Predict', 'Ramal', 'अनुमान लगाएं', 'Hulaan', 'Dự đoán'],
    ['Buat Prediksi', 'Make Prediction', 'Buat Ramalan', 'भविष्यवाणी करें', 'Gumawa ng Hula', 'Đưa ra Dự đoán'],
    ['Kirim Prediksi', 'Submit Prediction', 'Hantar Ramalan', 'भविष्यवाणी जमा करें', 'Ipasa ang Hula', 'Gửi Dự đoán'],
    ['Peringkat', 'Rank', 'Kedudukan', 'रैंक', 'Ranggo', 'Hạng'],
    ['Manager', 'Manager', 'Pengurus', 'मैनेजर', 'Manager', 'Quản lý'],
    ['Skor', 'Score', 'Skor', 'स्कोर', 'Iskor', 'Điểm'],
    ['Benar', 'Correct', 'Betul', 'सही', 'Tama', 'Đúng'],

    // Lelang Referral Page
    ['Rekrut downline berstatus FREE menggunakan Gold (SINK)', 'Recruit FREE downlines using Gold (SINK)', 'Rekrut downline berstatus FREE menggunakan Gold (SINK)', 'गोल्ड (सिंक) का उपयोग करके मुफ़्त डाउनलाइन भर्ती करें', 'Mag-recruit ng FREE na downline gamit ang Gold (SINK)', 'Chiêu mộ tuyến dưới TỰ DO bằng Gold (Tiêu hao)'],
    ['Referral Saya', 'My Referrals', 'Rujukan Saya', 'मेरे रेफ़रल', 'Aking mga Referral', 'Giới thiệu của Tôi'],
    ['Refresh', 'Refresh', 'Muat Semula', 'रिफ्रेश', 'I-refresh', 'Làm mới'],
    ['Bursa Lelang Hak Referral (7 Hari)', 'Referral Rights Auction Market (7 Days)', 'Bursa Lelongan Hak Rujukan (7 Hari)', 'रेफ़रल अधिकार नीलामी बाज़ार (7 दिन)', 'Merkado ng Subasta ng Referral (7 Araw)', 'Sàn Đấu giá Quyền Giới thiệu (7 Ngày)'],
    ['Daftar Downline FREE yang Sedang Dilelang', 'FREE Downlines Currently on Auction', 'Senarai Downline FREE yang Sedang Dilelong', 'नीलामी में मौजूद मुफ़्त डाउनलाइन सूची', 'Listahan ng mga FREE Downline na Isinusubasta', 'Danh sách Tuyển giới thiệu TỰ DO Đang Đấu giá'],
    ['Memuat daftar lelang aktif...', 'Loading active auctions...', 'Memuatkan senarai lelongan aktif...', 'सक्रिय नीलामी सूची लोड हो रही है...', 'Nilo-load ang mga aktibong subasta...', 'Đang tải danh sách đấu giá...'],
    ['Riwayat Lelang Referral Selesai', 'Completed Referral Auctions History', 'Sejarah Lelongan Rujukan Selesai', 'पूर्ण रेफ़रल नीलामी इतिहास', 'Kasaysayan ng Natapos na Subasta ng Referral', 'Lịch sử Đấu giá Giới thiệu Đã xong'],
    ['Memuat riwayat lelang...', 'Loading auction history...', 'Memuatkan sejarah lelongan...', 'नीलामी इतिहास लोड हो रहा है...', 'Nilo-load ang kasaysayan ng subasta...', 'Đang tải lịch sử đấu giá...'],
    ['Belum ada lelang referral yang selesai.', 'No completed referral auctions yet.', 'Belum ada lelongan rujukan yang selesai.', 'अभी तक कोई रेफ़रल नीलामी पूरी नहीं हुई।', 'Wala pang natapos na subasta ng referral.', 'Chưa có phiên đấu giá nào hoàn tất.'],
    ['Akun Anda sendiri tidak bisa ditawar.', 'You cannot bid on your own account.', 'Akaun anda sendiri tidak boleh dibida.', 'आप अपने खुद के खाते पर बोली नहीं लगा सकते।', 'Hindi ka maaaring mag-bid sa sarili mong account.', 'Không thể tự đấu giá tài khoản của chính bạn.'],
    ['Anda sedang memimpin lelang ini!', 'You are leading this auction!', 'Anda sedang mendahului lelongan ini!', 'आप इस नीलामी में आगे चल रहे हैं!', 'Ikaw ang nangunguna sa subastang ito!', 'Bạn đang dẫn đầu phiên đấu giá này!'],
    ['Ya, Pasang Bid', 'Yes, Place Bid', 'Ya, Buat Bidaan', 'हाँ, बोली लगाएं', 'Oo, Mag-bid', 'Có, Đặt giá'],
    ['Waktu Selesai', 'End Time', 'Masa Tamat', 'समाप्ति समय', 'Oras ng Pagtatapos', 'Thời gian Kết thúc'],
    ['Downline', 'Downline', 'Downline', 'डाउनलाइन', 'Downline', 'Tuyến dưới'],
    ['Pemenang', 'Winner', 'Pemenang', 'विजेता', 'Nanalo', 'Người thắng'],
    ['Bid Menang', 'Winning Bid', 'Bidaan Menang', 'विजयी बोली', 'Nanalong Bid', 'Giá thắng'],
    ['Masa Bakti Baru', 'New Tenure', 'Tempoh Perkhidmatan Baharu', 'नया कार्यकाल', 'Bagong Termino', 'Thời hạn Mới'],

    // Akun Saya Page
    ['Kelola profil, referral & pengaturan akun Anda', 'Manage your profile, referrals & account settings', 'Urus profil, rujukan & tetapan akaun anda', 'अपनी प्रोफ़ाइल, रेफ़रल और खाता सेटिंग्स प्रबंधित करें', 'Pamahalaan ang iyong profile, referral at mga setting ng account', 'Quản lý hồ sơ, giới thiệu & cài đặt tài khoản'],
    ['Profil', 'Profile', 'Profil', 'प्रोफ़ाइल', 'Profile', 'Hồ sơ'],
    ['Keamanan', 'Security', 'Keselamatan', 'सुरक्षा', 'Seguridad', 'Bảo mật'],
    ['Informasi Profil', 'Profile Information', 'Maklumat Profil', 'प्रोफ़ाइल जानकारी', 'Impormasyon ng Profile', 'Thông tin Hồ sơ'],
    ['Klik ikon kamera untuk upload foto profil (Max 2MB)', 'Click the camera icon to upload profile photo (Max 2MB)', 'Klik ikon kamera untuk muat naik foto profil (Maks 2MB)', 'प्रोफ़ाइल फ़ोटो अपलोड करने के लिए कैमरा आइकन पर क्लिक करें (अधिकतम 2MB)', 'I-click ang icon ng kamera upang mag-upload ng larawan (Max 2MB)', 'Nhấn biểu tượng máy ảnh để tải ảnh đại diện (Tối đa 2MB)'],
    ['Hapus Foto', 'Remove Photo', 'Padam Foto', 'फ़ोटो हटाएं', 'Alisin ang Larawan', 'Xóa Ảnh'],
    ['Email tidak dapat diubah', 'Email cannot be changed', 'E-mel tidak boleh ditukar', 'ईमेल बदला नहीं जा सकता', 'Hindi maaaring palitan ang email', 'Không thể thay đổi email'],
    ['Negara', 'Country', 'Negara', 'देश', 'Bansa', 'Quốc gia'],
    ['Indonesia', 'Indonesia', 'Indonesia', 'इंडोनेशिया', 'Indonesia', 'Indonesia'],
    ['Malaysia', 'Malaysia', 'Malaysia', 'मलेशिया', 'Malaysia', 'Malaysia'],
    ['Filipina', 'Philippines', 'Filipina', 'फ़िलीपींस', 'Pilipinas', 'Philippines'],
    ['Singapura', 'Singapore', 'Singapura', 'सिंगापुर', 'Singapore', 'Singapore'],
    ['Thailand', 'Thailand', 'Thailand', 'थाईलैंड', 'Thailand', 'Thái Lan'],
    ['Vietnam', 'Vietnam', 'Vietnam', 'वियतनाम', 'Vietnam', 'Việt Nam'],
    ['Kota', 'City', 'Bandar', 'शहर', 'Lungsod', 'Thành phố'],
    ['Bio/Deskripsi', 'Bio/Description', 'Bio/Penerangan', 'बायो/विवरण', 'Bio/Paglalarawan', 'Tiểu sử/Mô tả'],
    ['Ceritakan tentang tim Anda...', 'Tell us about your team...', 'Ceritakan tentang pasukan anda...', 'अपनी टीम के बारे में बताएं...', 'Ikuwento ang tungkol sa iyong koponan...', 'Chia sẻ về đội của bạn...'],
    ['Program Referral Bagi Hasil (5%)', 'Revenue Share Referral Program (5%)', 'Program Rujukan Perkongsian Hasil (5%)', 'रेवेन्यू शेयर रेफ़रल प्रोग्राम (5%)', 'Programa sa Referral na may 5% Bahagi sa Kita', 'Chương trình Giới thiệu Chia sẻ Doanh thu (5%)'],
    ['Salin Link Referral', 'Copy Referral Link', 'Salin Pautan Rujukan', 'रेफ़रल लिंक कॉपी करें', 'Kopyahin ang Referral Link', 'Sao chép Liên kết Giới thiệu'],
    ['Kelola Downline', 'Manage Downlines', 'Urus Downline', 'डाउनलाइन प्रबंधित करें', 'Pamahalaan ang Downline', 'Quản lý Tuyển dưới'],
    ['Link & Kode Undangan Referral Anda', 'Your Referral Invite Link & Code', 'Pautan & Kod Jemputan Rujukan Anda', 'आपका रेफ़रल आमंत्रण लिंक और कोड', 'Iyong Referral Invite Link at Code', 'Liên kết & Mã Mời Giới thiệu của Bạn'],
    ['Salin Link', 'Copy Link', 'Salin Pautan', 'लिंक कॉपी करें', 'Kopyahin ang Link', 'Sao chép Liên kết'],
    ['Punya Kode Referral Upline? (Khusus Akun Baru)', 'Have an Upline Referral Code? (New Accounts Only)', 'Ada Kod Rujukan Upline? (Akaun Baharu Sahaja)', 'क्या आपके पास अपलाइन रेफ़रल कोड है? (केवल नए खाते)', 'May Upline Referral Code ka ba? (Mga Bagong Account Lang)', 'Có Mã Giới thiệu Cấp trên? (Chỉ Tài khoản Mới)'],
    ['Contoh: ESB-1A2B3C4D', 'Example: ESB-1A2B3C4D', 'Contoh: ESB-1A2B3C4D', 'उदाहरण: ESB-1A2B3C4D', 'Halimbawa: ESB-1A2B3C4D', 'Ví dụ: ESB-1A2B3C4D'],
    ['Tautkan Upline', 'Bind Upline', 'Pautkan Upline', 'अपलाइन लिंक करें', 'I-link ang Upline', 'Liên kết Cấp trên'],
    ['Daftar Downline & Kunci Masa Bakti (Lock)', 'Downline List & Tenure Lock', 'Senarai Downline & Kunci Tempoh Perkhidmatan', 'डाउनलाइन सूची और कार्यकाल लॉक', 'Listahan ng Downline at Lock ng Termino', 'Danh sách Tuyển dưới & Gia hạn Thời hạn'],
    ['Memuat daftar downline...', 'Loading downline list...', 'Memuatkan senarai downline...', 'डाउनलाइन सूची लोड हो रही है...', 'Nilo-load ang listahan ng downline...', 'Đang tải danh sách tuyển dưới...'],
    ['Riwayat Komisi Referral (5%)', 'Referral Commission History (5%)', 'Sejarah Komisen Rujukan (5%)', 'रेफ़रल कमीशन इतिहास (5%)', 'Kasaysayan ng Komisyon sa Referral (5%)', 'Lịch sử Hoa hồng Giới thiệu (5%)'],
    ['Memuat riwayat komisi...', 'Loading commission history...', 'Memuatkan sejarah komisen...', 'कमीशन इतिहास लोड हो रहा है...', 'Nilo-load ang kasaysayan ng komisyon...', 'Đang tải lịch sử hoa hồng...'],
    ['Keamanan Akun', 'Account Security', 'Keselamatan Akaun', 'खाता सुरक्षा', 'Seguridad ng Account', 'Bảo mật Tài khoản'],
    ['Ganti Password', 'Change Password', 'Tukar Kata Laluan', 'पासवर्ड बदलें', 'Palitan ang Password', 'Đổi Mật khẩu'],
    ['Password Baru', 'New Password', 'Kata Laluan Baharu', 'नया पासवर्ड', 'Bagong Password', 'Mật khẩu Mới'],
    ['Minimal 6 karakter', 'Minimum 6 characters', 'Minimum 6 aksara', 'न्यूनतम 6 अक्षर', 'Hindi bababa sa 6 na karakter', 'Tối thiểu 6 ký tự'],
    ['Konfirmasi Password Baru', 'Confirm New Password', 'Sahkan Kata Laluan Baharu', 'नए पासवर्ड की पुष्टि करें', 'Kumpirmahin ang Bagong Password', 'Xác nhận Mật khẩu Mới'],
    ['Ubah Password', 'Update Password', 'Kemas Kini Kata Laluan', 'पासवर्ड अपडेट करें', 'I-update ang Password', 'Cập nhật Mật khẩu'],
    ['Two-Factor Authentication (2FA)', 'Two-Factor Authentication (2FA)', 'Pengesahan Dua Faktor (2FA)', 'दो-कारक प्रमाणीकरण (2FA)', 'Two-Factor Authentication (2FA)', 'Xác thực Hai yếu tố (2FA)'],
    ['Tambahkan lapisan keamanan ekstra pada akun Anda.', 'Add an extra layer of security to your account.', 'Tambah lapisan keselamatan tambahan pada akaun anda.', 'अपने खाते में सुरक्षा की अतिरिक्त परत जोड़ें।', 'Magdagdag ng karagdagang seguridad sa iyong account.', 'Thêm lớp bảo mật bổ sung cho tài khoản của bạn.'],
    ['Aktifkan 2FA', 'Enable 2FA', 'Aktifkan 2FA', '2FA सक्षम करें', 'I-enable ang 2FA', 'Bật 2FA'],
    ['Session Aktif', 'Active Sessions', 'Sesi Aktif', 'सक्रिय सत्र', 'Mga Aktibong Session', 'Phiên Đăng nhập Hiện tại'],
    ['Kelola perangkat yang login ke akun Anda.', 'Manage devices logged into your account.', 'Urus peranti yang log masuk ke akaun anda.', 'अपने खाते में लॉगिन किए गए उपकरणों को प्रबंधित करें।', 'Pamahalaan ang mga device na naka-login sa iyong account.', 'Quản lý các thiết bị đang đăng nhập tài khoản của bạn.'],
    ['Logout Semua Perangkat', 'Logout All Devices', 'Log Keluar Semua Peranti', 'सभी उपकरणों से लॉगआउट करें', 'I-logout ang Lahat ng Device', 'Đăng xuất Mọi thiết bị'],
    ['Belum ada downline. Bagikan link referral Anda untuk mulai mendapatkan komisi 5%!', 'No downlines yet. Share your referral link to start earning 5% commission!', 'Belum ada downline. Kongsi pautan rujukan anda untuk mula menjana komisen 5%!', 'अभी कोई डाउनलाइन नहीं है। 5% कमीशन कमाने के लिए अपना रेफ़रल लिंक साझा करें!', 'Wala pang downline. Ibahagi ang iyong referral link upang kumita ng 5% komisyon!', 'Chưa có tuyến dưới nào. Hãy chia sẻ liên kết giới thiệu để bắt đầu nhận hoa hồng 5%!'],
    ['Belum ada riwayat komisi match dari downline.', 'No match commission history from downlines yet.', 'Belum ada sejarah komisen perlawanan daripada downline.', 'डाउनलाइन से अभी कोई मैच कमीशन इतिहास नहीं है।', 'Wala pang kasaysayan ng komisyon mula sa mga downline.', 'Chưa có lịch sử hoa hồng trận đấu từ tuyến dưới.'],
    ['Status', 'Status', 'Status', 'स्थिति', 'Katayuan', 'Trạng thái'],
    ['Masa Bakti', 'Tenure', 'Tempoh Perkhidmatan', 'कार्यकाल', 'Termino', 'Thời hạn'],
    ['Match Komisi', 'Commission Matches', 'Perlawanan Komisen', 'कमीशन मैच', 'Mga Laban na may Komisyon', 'Trận có Hoa hồng'],
    ['Total Komisi', 'Total Commission', 'Jumlah Komisen', 'कुल कमीशन', 'Kabuuang Komisyon', 'Tổng Hoa hồng'],
    ['Kunci / Perpanjang', 'Lock / Extend', 'Kunci / Lanjut', 'लॉक / बढ़ाएं', 'I-lock / Pahabain', 'Khóa / Gia hạn'],
    ['TERIKAT', 'BOUND', 'TERIKAT', 'बद्ध', 'NAKATALI', 'ĐÃ RÀNG BUỘC'],
    ['FREE (LELANG)', 'FREE (AUCTION)', 'FREE (LELONG)', 'मुफ़्त (नीलामी)', 'FREE (SUBASTA)', 'TỰ DO (ĐẤU GIÁ)'],
    ['Ya, Bayar', 'Yes, Pay', 'Ya, Bayar', 'हाँ, भुगतान करें', 'Oo, Magbayad', 'Có, Thanh toán'],
    ['Lihat di Lelang', 'View in Auction', 'Lihat di Lelongan', 'नीलामी में देखें', 'Tingnan sa Subasta', 'Xem trong Đấu giá'],
    ['Match ID', 'Match ID', 'ID Perlawanan', 'मैच ID', 'Match ID', 'Mã Trận'],
    ['Reward Match', 'Match Reward', 'Ganjaran Perlawanan', 'मैच पुरस्कार', 'Premyo sa Laban', 'Thưởng Trận đấu'],

    // Dana Klub Page
    ['Manajemen Keuangan Lengkap', 'Complete Financial Management', 'Pengurusan Kewangan Lengkap', 'संपूर्ण वित्तीय प्रबंधन', 'Kumpletong Pamamahala ng Pananalapi', 'Quản lý Tài chính Toàn diện'],
    ['Saldo Klub Anda', 'Your Club Balances', 'Baki Kelab Anda', 'आपका क्लब बैलेंस', 'Balanse ng Iyong Club', 'Số dư Câu lạc bộ'],
    ['Laporan Keuangan', 'Financial Report', 'Laporan Kewangan', 'वित्तीय रिपोर्ट', 'Ulat sa Pananalapi', 'Báo cáo Tài chính'],
    ['Pemasukan Minggu Ini', 'Income This Week', 'Pendapatan Minggu Ini', 'इस सप्ताह की आय', 'Kita Ngayong Linggo', 'Thu nhập Tuần này'],
    ['Pengeluaran Minggu Ini', 'Expenses This Week', 'Perbelanjaan Minggu Ini', 'इस सप्ताह का खर्च', 'Gastusin Ngayong Linggo', 'Chi tiêu Tuần này'],
    ['Saldo Bersih', 'Net Balance', 'Baki Bersih', 'शुद्ध शेष', 'Net na Balanse', 'Số dư Ròng'],
    ['Sumber Pemasukan', 'Income Sources', 'Sumber Pendapatan', 'आय के स्रोत', 'Mga Pinagkukunan ng Kita', 'Nguồn Thu nhập'],
    ['Hadiah Pertandingan', 'Match Rewards', 'Ganjaran Perlawanan', 'मैच पुरस्कार', 'Mga Premyo sa Laban', 'Thưởng Trận đấu'],
    ['Memuat aturan reward...', 'Loading reward rules...', 'Memuatkan peraturan ganjaran...', 'पुरस्कार नियम लोड हो रहे हैं...', 'Nilo-load ang mga panuntunan sa premyo...', 'Đang tải quy tắc phần thưởng...'],
    ['Sponsor Mingguan', 'Weekly Sponsors', 'Penaja Mingguan', 'साप्ताहिक प्रायोजक', 'Lingguhang Sponsor', 'Tài trợ Hằng tuần'],
    ['Berdasarkan popularitas klub & performa tim', 'Based on club popularity & team performance', 'Berdasarkan populariti kelab & prestasi pasukan', 'क्लब की लोकप्रियता और टीम के प्रदर्शन के आधार पर', 'Batay sa popularidad ng club at performance ng koponan', 'Dựa trên độ nổi tiếng và phong độ đội'],
    ['Penjualan Tiket', 'Ticket Sales', 'Jualan Tiket', 'टिकट बिक्री', 'Pagbebenta ng Tiket', 'Bán Vé'],
    ['Berdasarkan level stadion & jumlah penonton', 'Based on stadium level & attendance', 'Berdasarkan tahap stadium & jumlah penonton', 'स्टेडियम स्तर और दर्शकों की संख्या के आधार पर', 'Batay sa antas ng estadyum at dami ng manonood', 'Dựa trên cấp sân vận động & lượng khán giả'],
    ['Hadiah untuk prediksi yang tepat', 'Rewards for accurate predictions', 'Ganjaran untuk ramalan yang tepat', 'सटीक भविष्यवाणियों के लिए पुरस्कार', 'Mga premyo para sa tamang hula', 'Phần thưởng cho dự đoán chính xác'],
    ['Top-Up Diamond', 'Diamond Top-Up', 'Tambah Nilai Diamond', 'डायमंड टॉप-अप', 'Top-Up ng Diamond', 'Nạp Diamond'],
    ['Total Diamond yang dibeli', 'Total Diamonds purchased', 'Jumlah Diamond yang dibeli', 'कुल खरीदे गए डायमंड', 'Kabuuang biniling Diamond', 'Tổng Diamond đã mua'],
    ['Rincian Pengeluaran', 'Expense Breakdown', 'Butiran Perbelanjaan', 'खर्च का विवरण', 'Detalye ng mga Gastos', 'Chi tiết Chi tiêu'],
    ['Gaji Pemain', 'Player Salaries', 'Gaji Pemain', 'खिलाड़ियों का वेतन', 'Sahod ng Manlalaro', 'Lương Tuyển thủ'],
    ['Gaji Staff (Coach & Scout)', 'Staff Salaries (Coach & Scout)', 'Gaji Staf (Jurulatih & Pencari Bakat)', 'स्टाफ वेतन (कोच और स्काउट)', 'Sahod ng Staff (Coach at Scout)', 'Lương Nhân sự (HLV & Tuyển trạch)'],
    ['Maintenance Stadion', 'Stadium Maintenance', 'Penyelenggaraan Stadium', 'स्टेडियम रखरखाव', 'Pagpapanatili ng Estadyum', 'Bảo trì Sân vận động'],
    ['Biaya pelatihan', 'Training expenses', 'Kos latihan', 'प्रशिक्षण खर्च', 'Gastos sa pagsasanay', 'Chi phí đào tạo'],
    ['Total Pengeluaran Mingguan', 'Total Weekly Expenses', 'Jumlah Perbelanjaan Mingguan', 'कुल साप्ताहिक खर्च', 'Kabuuang Lingguhang Gastos', 'Tổng Chi tiêu Hằng tuần'],
    ['Proyeksi Keuangan', 'Financial Projection', 'Unjuran Kewangan', 'वित्तीय अनुमान', 'Pagtataya sa Pananalapi', 'Dự báo Tài chính'],
    ['Estimasi Pemasukan Minggu Depan:', 'Estimated Next Week Income:', 'Anggaran Pendapatan Minggu Depan:', 'अगले सप्ताह की अनुमानित आय:', 'Tinatayang Kita sa Susunod na Linggo:', 'Thu nhập Dự kiến Tuần tới:'],
    ['Estimasi Pengeluaran Tetap:', 'Estimated Fixed Expenses:', 'Anggaran Perbelanjaan Tetap:', 'अनुमानित निश्चित खर्च:', 'Tinatayang Nakapirming Gastos:', 'Chi phí Cố định Dự kiến:'],
    ['Proyeksi Saldo Bersih:', 'Projected Net Balance:', 'Unjuran Baki Bersih:', 'अनुमानित शुद्ध शेष:', 'Tinatayang Net na Balanse:', 'Số dư Ròng Dự kiến:'],
    ['* Berdasarkan rata-rata 4 minggu terakhir', '* Based on the last 4-week average', '* Berdasarkan purata 4 minggu terakhir', '* पिछले 4 सप्ताह के औसत पर आधारित', '* Batay sa average ng nakaraang 4 na linggo', '* Dựa trên trung bình 4 tuần gần nhất'],
    ['Export Laporan (CSV)', 'Export Report (CSV)', 'Eksport Laporan (CSV)', 'रिपोर्ट निर्यात करें (CSV)', 'I-export ang Ulat (CSV)', 'Xuất Báo cáo (CSV)'],
    ['Belum ada catatan Ledger.', 'No Ledger records yet.', 'Belum ada rekod Lejar.', 'अभी तक कोई लेजर रिकॉर्ड नहीं।', 'Wala pang tala ng Ledger.', 'Chưa có bản ghi Sổ cái.'],
    ['Ledger Keuangan Permanen (Validasi Server — tidak dapat diubah atau dihapus)', 'Permanent Financial Ledger (Server Validated — cannot be edited or deleted)', 'Lejar Kewangan Kekal (Disahkan Pelayan — tidak boleh disunting atau dipadam)', 'स्थायी वित्तीय लेजर (सर्वर द्वारा सत्यापित — संपादित या हटाया नहीं जा सकता)', 'Permanenteng Financial Ledger (Beripikado ng Server — hindi maaaring baguhin o burahin)', 'Sổ cái Tài chính Vĩnh viễn (Xác thực Máy chủ — không thể sửa hoặc xóa)'],
    ['Profit', 'Profit', 'Untung', 'लाभ', 'Kita', 'Có lãi'],
    ['Defisit', 'Deficit', 'Defisit', 'घाटा', 'Kakulangan', 'Thâm hụt'],
    ['Impas', 'Break-even', 'Pulang Modal', 'ब्रेक-ईवन', 'Tabla', 'Hòa vốn'],

    // Pendanaan Klub Page
    ['Top-up Dana untuk Klub Anda', 'Top up funds for your club', 'Tambah nilai dana untuk kelab anda', 'अपने क्लब के लिए फंड टॉप-अप करें', 'Mag-top up ng pondo para sa iyong club', 'Nạp quỹ cho Câu lạc bộ của bạn'],
    ['1. Pilih Paket Pendanaan', '1. Choose Funding Package', '1. Pilih Pakej Pembiayaan', '1. फंडिंग पैकेज चुनें', '1. Piliin ang Pakete ng Pagpopondo', '1. Chọn Gói Nạp'],
    ['Pilih paket Diamond & Bonus Gold untuk klub Anda (verifikasi manual oleh Admin, saldo masuk setelah disetujui)', 'Select a Diamond & Bonus Gold package for your club (manual Admin verification, balance added after approval)', 'Pilih pakej Diamond & Bonus Gold untuk kelab anda (pengesahan manual oleh Pentadbir, baki masuk selepas diluluskan)', 'अपने क्लब के लिए डायमंड और बोनस गोल्ड पैकेज चुनें (एडमिन द्वारा मैन्युअल सत्यापन, अनुमोदन के बाद बैलेंस जुड़ेगा)', 'Pumili ng Diamond at Bonus Gold package para sa iyong club (manual na pagberipika ng Admin, idaragdag ang balanse pagkatapos maaprubahan)', 'Chọn gói Diamond & Gold Tặng thêm cho CLB của bạn (Admin xác minh thủ công, số dư cộng sau khi duyệt)'],
    ['POPULER', 'POPULAR', 'POPULAR', 'लोकप्रिय', 'SIKAT', 'PHỔ BIẾN'],
    ['Verifikasi Manual Admin', 'Manual Admin Verification', 'Pengesahan Manual Pentadbir', 'मैन्युअल एडमिन सत्यापन', 'Manual na Pagberipika ng Admin', 'Admin Xác minh Thủ công'],
    ['Pilih Paket', 'Select Package', 'Pilih Pakej', 'पैकेज चुनें', 'Pumili ng Pakete', 'Chọn Gói'],
    ['Paket Dipilih', 'Package Selected', 'Pakej Dipilih', 'पैकेज चयनित', 'Napili ang Pakete', 'Đã chọn Gói'],
    ['2. Metode Pembayaran Manual', '2. Manual Payment Methods', '2. Kaedah Pembayaran Manual', '2. मैन्युअल भुगतान विधियाँ', '2. Manual na Paraan ng Pagbabayad', '2. Phương thức Thanh toán Thủ công'],
    ['QRIS DANA Bisnis', 'QRIS DANA Business', 'QRIS DANA Perniagaan', 'QRIS DANA बिज़नेस', 'QRIS DANA Business', 'QRIS DANA Doanh nghiệp'],
    ['Crypto (USDT Solana)', 'Crypto (USDT Solana)', 'Kripto (USDT Solana)', 'क्रिप्टो (USDT सोलाना)', 'Crypto (USDT Solana)', 'Tiền mã hóa (USDT Solana)'],
    ['Scan QRIS DANA Bisnis & upload struk / nomor referensi', 'Scan QRIS DANA Business & upload receipt / reference number', 'Imbas QRIS DANA Perniagaan & muat naik resit / nombor rujukan', 'QRIS DANA बिज़नेस स्कैन करें और रसीद / संदर्भ संख्या अपलोड करें', 'I-scan ang QRIS DANA Business at i-upload ang resibo / reference number', 'Quét mã QRIS DANA & tải lên hóa đơn / mã tham chiếu'],
    ['Transfer USDT jaringan Solana (SPL) & masukkan TXID', 'Transfer USDT via Solana (SPL) network & enter TXID', 'Pindahkan USDT rangkaian Solana (SPL) & masukkan TXID', 'सोलाना (SPL) नेटवर्क से USDT ट्रांसफर करें और TXID दर्ज करें', 'Magpadala ng USDT sa Solana (SPL) network at ilagay ang TXID', 'Chuyển USDT qua mạng Solana (SPL) & nhập mã TXID'],
    ['Instruksi Transfer QRIS DANA Bisnis', 'QRIS DANA Business Transfer Instructions', 'Arahan Pindahan QRIS DANA Perniagaan', 'QRIS DANA बिज़नेस ट्रांसफर निर्देश', 'Mga Tagubilin sa Paglipat ng QRIS DANA', 'Hướng dẫn Chuyển khoản QRIS DANA'],
    ['Buka aplikasi DANA, e-wallet, atau mobile banking yang mendukung QRIS.', 'Open DANA, e-wallet, or any mobile banking app supporting QRIS.', 'Buka aplikasi DANA, e-dompet, atau perbankan mudah alih yang menyokong QRIS.', 'DANA, ई-वॉलेट, या QRIS सपोर्ट करने वाला मोबाइल बैंकिंग ऐप खोलें।', 'Buksan ang DANA, e-wallet, o mobile banking app na sumusuporta sa QRIS.', 'Mở ứng dụng DANA, ví điện tử hoặc ngân hàng hỗ trợ QRIS.'],
    ['Scan QRIS DANA Bisnis di samping dan transfer sesuai nominal paket.', 'Scan the QRIS DANA Business code beside and transfer the exact package amount.', 'Imbas kod QRIS DANA Perniagaan di sebelah dan pindahkan jumlah pakej yang tepat.', 'बगल में दिए गए QRIS DANA बिज़नेस को स्कैन करें और सटीक पैकेज राशि ट्रांसफर करें।', 'I-scan ang QRIS DANA Business sa tabi at magpadala ng eksaktong halaga ng pakete.', 'Quét mã QRIS DANA bên cạnh và chuyển đúng số tiền của gói.'],
    ['Nominal Transfer:', 'Transfer Amount:', 'Jumlah Pindahan:', 'ट्रांसफर राशि:', 'Halaga ng Ililipat:', 'Số tiền Chuyển:'],
    ['Nomor Referensi Transaksi DANA / QRIS', 'DANA / QRIS Transaction Reference Number', 'Nombor Rujukan Transaksi DANA / QRIS', 'DANA / QRIS लेनदेन संदर्भ संख्या', 'Reference Number ng Transaksyon sa DANA / QRIS', 'Mã Tham chiếu Giao dịch DANA / QRIS'],
    ['Contoh: DANA-REF-20261125001', 'Example: DANA-REF-20261125001', 'Contoh: DANA-REF-20261125001', 'उदाहरण: DANA-REF-20261125001', 'Halimbawa: DANA-REF-20261125001', 'Ví dụ: DANA-REF-20261125001'],
    ['Atau Upload Foto Struk Bukti Transfer (PNG/JPG/WEBP, maks 2 MB)', 'Or Upload Transfer Receipt Photo (PNG/JPG/WEBP, max 2 MB)', 'Atau Muat Naik Foto Resit Bukti Pindahan (PNG/JPG/WEBP, maks 2 MB)', 'या ट्रांसफर रसीद की फ़ोटो अपलोड करें (PNG/JPG/WEBP, अधिकतम 2 MB)', 'O Mag-upload ng Larawan ng Resibo ng Paglipat (PNG/JPG/WEBP, max 2 MB)', 'Hoặc Tải lên Ảnh Biên lai Chuyển khoản (PNG/JPG/WEBP, tối đa 2 MB)'],
    ['Alamat Wallet Solana & Instruksi Transfer', 'Solana Wallet Address & Transfer Instructions', 'Alamat Dompet Solana & Arahan Pindahan', 'सोलाना वॉलेट पता और ट्रांसफर निर्देश', 'Solana Wallet Address at mga Tagubilin sa Paglipat', 'Địa chỉ Ví Solana & Hướng dẫn Chuyển'],
    ['Copy Alamat', 'Copy Address', 'Salin Alamat', 'पता कॉपी करें', 'Kopyahin ang Address', 'Sao chép Địa chỉ'],
    ['Alamat wallet Solana disalin ke clipboard!', 'Solana wallet address copied to clipboard!', 'Alamat dompet Solana disalin ke papan keratan!', 'सोलाना वॉलेट पता क्लिपबोर्ड पर कॉपी हो गया!', 'Nakopya ang Solana wallet address sa clipboard!', 'Đã sao chép địa chỉ ví Solana!'],
    ['Copy alamat Wallet Solana atau scan QR Code di samping.', 'Copy the Solana Wallet address or scan the QR Code beside.', 'Salin alamat Dompet Solana atau imbas Kod QR di sebelah.', 'सोलाना वॉलेट पता कॉपी करें या बगल में दिए QR कोड को स्कैन करें।', 'Kopyahin ang Solana Wallet address o i-scan ang QR Code sa tabi.', 'Sao chép địa chỉ Ví Solana hoặc quét mã QR bên cạnh.'],
    ['TXID (Transaction Hash) Solana *', 'Solana TXID (Transaction Hash) *', 'TXID (Transaction Hash) Solana *', 'सोलाना TXID (ट्रांज़ैक्शन हैश) *', 'Solana TXID (Transaction Hash) *', 'Mã TXID (Transaction Hash) Solana *'],
    ['Masukkan TXID transaksi Solana (16-128 karakter alfanumerik)', 'Enter Solana transaction TXID (16-128 alphanumeric chars)', 'Masukkan TXID transaksi Solana (16-128 aksara alfanumerik)', 'सोलाना लेनदेन TXID दर्ज करें (16-128 अल्फ़ान्यूमेरिक अक्षर)', 'Ilagay ang Solana transaction TXID (16-128 alphanumeric na karakter)', 'Nhập TXID giao dịch Solana (16-128 ký tự chữ số)'],
    ['Beli Paket', 'Buy Package', 'Beli Pakej', 'पैकेज खरीदें', 'Bilhin ang Pakete', 'Mua Gói'],
    ['Mengirim ke Antrean Verifikasi...', 'Sending to Verification Queue...', 'Menghantar ke Giliran Pengesahan...', 'सत्यापन कतार में भेजा जा रहा है...', 'Ipinapadala sa Pila ng Pagberipika...', 'Đang gửi vào Hàng đợi Xác minh...'],
    ['Riwayat Pendanaan (Server Top-Up Queue)', 'Funding History (Server Top-Up Queue)', 'Sejarah Pembiayaan (Giliran Tambah Nilai Pelayan)', 'फंडिंग इतिहास (सर्वर टॉप-अप कतार)', 'Kasaysayan ng Pagpopondo (Server Top-Up Queue)', 'Lịch sử Nạp quỹ (Hàng đợi Xác minh Máy chủ)'],
    ['Belum ada riwayat pendanaan. Pilih paket & kirim bukti transfer pertama Anda.', 'No funding history yet. Select a package & submit your first transfer proof.', 'Belum ada sejarah pembiayaan. Pilih pakej & hantar bukti pindahan pertama anda.', 'अभी तक कोई फंडिंग इतिहास नहीं है। पैकेज चुनें और अपना पहला ट्रांसफर प्रमाण जमा करें।', 'Wala pang kasaysayan ng pagpopondo. Pumili ng pakete at ipasa ang iyong unang patunay ng paglipat.', 'Chưa có lịch sử nạp quỹ. Hãy chọn gói & gửi biên lai chuyển khoản đầu tiên của bạn.'],

    // Legal / Payment / Admin common
    ['Profil Platform & Studio Pengembang', 'Platform Profile & Developer Studio', 'Profil Platform & Studio Pembangun', 'प्लेटफ़ॉर्म प्रोफ़ाइल और डेवलपर स्टूडियो', 'Profile ng Platform at Developer Studio', 'Hồ sơ Nền tảng & Studio Phát triển'],
    ['Dokumen Legal & Transparansi Data', 'Legal Document & Data Transparency', 'Dokumen Undang-undang & Ketelusan Data', 'कानूनी दस्तावेज़ और डेटा पारदर्शिता', 'Legal na Dokumento at Transparency ng Datos', 'Tài liệu Pháp lý & Minh bạch Dữ liệu'],
    ['Perjanjian Pengguna & Tata Tertib Kompetisi', 'User Agreement & Competition Rules', 'Perjanjian Pengguna & Peraturan Pertandingan', 'उपयोगकर्ता समझौता और प्रतियोगिता नियम', 'Kasunduan ng Gumagamit at Mga Panuntunan sa Kumpetisyon', 'Thỏa thuận Người dùng & Quy tắc Thi đấu'],
    ['Tentang EsportBos', 'About EsportBos', 'Tentang EsportBos', 'EsportBos के बारे में', 'Tungkol sa EsportBos', 'Về EsportBos'],
    ['Visi & Pilar Ekosistem EsportBos', 'EsportBos Vision & Ecosystem Pillars', 'Visi & Tonggak Ekosistem EsportBos', 'EsportBos विज़न और इकोसिस्टम स्तंभ', 'Bisyon at mga Haligi ng Ecosystem ng EsportBos', 'Tầm nhìn & Trụ cột Hệ sinh thái EsportBos'],
    ['Cara Bermain EsportBos', 'How to Play EsportBos', 'Cara Bermain EsportBos', 'EsportBos कैसे खेलें', 'Paano Maglaro ng EsportBos', 'Cách Chơi EsportBos'],
    ['Siap Memimpin Klub Esports Anda Sendiri?', 'Ready to Lead Your Own Esports Club?', 'Bersedia Memimpin Kelab Esports Anda Sendiri?', 'क्या आप अपने खुद के ईस्पोर्ट्स क्लब का नेतृत्व करने के लिए तैयार हैं?', 'Handa Ka Na Bang Pamunuan ang Sarili Mong Esports Club?', 'Sẵn sàng Dẫn dắt Câu lạc bộ Esports của Riêng Bạn?'],
    ['Bergabunglah bersama manajer lain di EsportBos sekarang. Gratis untuk memulai, adil untuk dimainkan setiap hari.', 'Join fellow managers on EsportBos today. Free to start, fair to play every day.', 'Sertai pengurus lain di EsportBos sekarang. Percuma untuk bermula, adil untuk dimainkan setiap hari.', 'आज ही EsportBos पर अन्य मैनेजरों से जुड़ें। शुरू करने के लिए मुफ़्त, हर दिन खेलने के लिए निष्पक्ष।', 'Sumali sa ibang mga manager sa EsportBos ngayon. Libre magsimula, patas laruin araw-araw.', 'Tham gia cùng các nhà quản lý khác trên EsportBos ngay hôm nay. Miễn phí bắt đầu, công bằng mỗi ngày.'],
    ['Mulai Kelola Klub', 'Start Managing Club', 'Mula Urus Kelab', 'क्लब प्रबंधन शुरू करें', 'Simulan ang Pamamahala ng Club', 'Bắt đầu Quản lý Câu lạc bộ'],
    ['Konten', 'Contents', 'Kandungan', 'विषय-सूची', 'Mga Nilalaman', 'Mục lục'],
    ['Daftar Isi', 'Table of Contents', 'Isi Kandungan', 'विषय-सूची', 'Talaan ng Nilalaman', 'Mục lục'],
    ['Hubungi Kami', 'Contact Us', 'Hubungi Kami', 'संपर्क करें', 'Makipag-ugnayan sa Amin', 'Liên hệ với Chúng tôi'],
    ['Privasi & Transparansi EsportBos', 'EsportBos Privacy & Transparency', 'Privasi & Ketelusan EsportBos', 'EsportBos गोपनीयता और पारदर्शिता', 'Privacy at Transparency ng EsportBos', 'Quyền riêng tư & Minh bạch của EsportBos'],
    ['Kebijakan Privasi EsportBos', 'EsportBos Privacy Policy', 'Dasar Privasi EsportBos', 'EsportBos गोपनीयता नीति', 'Patakaran sa Privacy ng EsportBos', 'Chính sách Bảo mật EsportBos'],
    ['Perjanjian Hukum EsportBos', 'EsportBos Legal Agreement', 'Perjanjian Undang-undang EsportBos', 'EsportBos कानूनी समझौता', 'Legal na Kasunduan ng EsportBos', 'Thỏa thuận Pháp lý EsportBos'],
    ['Syarat & Ketentuan EsportBos', 'EsportBos Terms of Service', 'Syarat & Ketentuan EsportBos', 'EsportBos सेवा की शर्तें', 'Mga Tuntunin ng Serbisyo ng EsportBos', 'Điều khoản Dịch vụ EsportBos'],
    ['Tanggal Berlaku: 1 Desember 2026 • Pengelola: Solok Studio • Situs Web: https://esportbos.com', 'Effective Date: December 1, 2026 • Operator: Solok Studio • Website: https://esportbos.com', 'Tarikh Kuat Kuasa: 1 Disember 2026 • Pengendali: Solok Studio • Laman Web: https://esportbos.com', 'प्रभावी तिथि: 1 दिसंबर 2026 • संचालक: Solok Studio • वेबसाइट: https://esportbos.com', 'Petsa ng Pagkakabisa: Disyembre 1, 2026 • Tagapamahala: Solok Studio • Website: https://esportbos.com', 'Ngày hiệu lực: 1 tháng 12, 2026 • Vận hành bởi: Solok Studio • Trang web: https://esportbos.com'],
    ['Tanggal Berlaku: 1 Desember 2026 • Pengelola: Solok Studio • Domain: https://esportbos.com', 'Effective Date: December 1, 2026 • Operator: Solok Studio • Domain: https://esportbos.com', 'Tarikh Kuat Kuasa: 1 Disember 2026 • Pengendali: Solok Studio • Domain: https://esportbos.com', 'प्रभावी तिथि: 1 दिसंबर 2026 • संचालक: Solok Studio • डोमेन: https://esportbos.com', 'Petsa ng Pagkakabisa: Disyembre 1, 2026 • Tagapamahala: Solok Studio • Domain: https://esportbos.com', 'Ngày hiệu lực: 1 tháng 12, 2026 • Vận hành bởi: Solok Studio • Tên miền: https://esportbos.com'],
    ['01. Informasi yang Kami Kumpulkan', '01. Information We Collect', '01. Maklumat yang Kami Kumpul', '01. हम जो जानकारी एकत्र करते हैं', '01. Impormasyong Kinokolekta Namin', '01. Thông tin Chúng tôi Thu thập'],
    ['02. Firebase & Data Permainan', '02. Firebase & Game Data', '02. Data Firebase & Permainan', '02. Firebase और गेम डेटा', '02. Data ng Firebase at Laro', '02. Dữ liệu Firebase & Trò chơi'],
    ['02. Firebase & Infrastruktur Pihak Ketiga', '02. Firebase & Third-Party Infrastructure', '02. Infrastruktur Firebase & Pihak Ketiga', '02. Firebase और तृतीय-पक्ष अवसंरचना', '02. Imprastraktura ng Firebase at Third-Party', '02. Hạ tầng Firebase & Bên thứ ba'],
    ['03. Survei TheoremReach', '03. TheoremReach Surveys', '03. Tinjauan TheoremReach', '03. TheoremReach सर्वेक्षण', '03. Mga Survey ng TheoremReach', '03. Khảo sát TheoremReach'],
    ['03. Survei Opsional TheoremReach', '03. Optional TheoremReach Surveys', '03. Tinjauan Pilihan TheoremReach', '03. वैकल्पिक TheoremReach सर्वेक्षण', '03. Opsyonal na mga Survey ng TheoremReach', '03. Khảo sát Tùy chọn TheoremReach'],
    ['04. Cookies & Mitra Iklan', '04. Cookies & Advertising Partners', '04. Kuki & Rakan Pengiklanan', '04. कुकीज़ और विज्ञापन भागीदार', '04. Mga Cookie at Kasosyo sa Pag-aanunsyo', '04. Cookie & Đối tác Quảng cáo'],
    ['05. Anti-Curang & Keamanan IP', '05. Anti-Cheat & IP Security', '05. Anti-Tipu & Keselamatan IP', '05. एंटी-चीट और IP सुरक्षा', '05. Anti-Cheat at Seguridad sa IP', '05. Chống Gian lận & Bảo mật IP'],
    ['05. Anti-Curang & Penegakan Fair Play', '05. Anti-Cheat & Fair Play Enforcement', '05. Penguatkuasaan Anti-Tipu & Permainan Adil', '05. एंटी-चीट और फ़ेयर प्ले प्रवर्तन', '05. Pagpapatupad ng Anti-Cheat at Patas na Laro', '05. Thực thi Chống Gian lận & Chơi Công bằng'],
    ['06. Hak Anda & Privasi Anak', "06. Your Rights & Children's Privacy", '06. Hak Anda & Privasi Kanak-kanak', '06. आपके अधिकार और बच्चों की गोपनीयता', '06. Iyong mga Karapatan at Privacy ng Kabataan', '06. Quyền của Bạn & Quyền riêng tư Trẻ em'],
    ['07. Hubungi Kami', '07. Contact Us', '07. Hubungi Kami', '07. हमसे संपर्क करें', '07. Makipag-ugnayan sa Amin', '07. Liên hệ'],
    ['01. Penerimaan Syarat & Ketentuan', '01. Acceptance of Terms', '01. Penerimaan Syarat', '01. शर्तों की स्वीकृति', '01. Pagtanggap sa mga Tuntunin', '01. Chấp nhận Điều khoản'],
    ['02. Akun & Autentikasi Firebase', '02. Accounts & Firebase Auth', '02. Akaun & Pengesahan Firebase', '02. खाते और Firebase प्रमाणीकरण', '02. Mga Account at Firebase Auth', '02. Tài khoản & Xác thực Firebase'],
    ['02. Akun Pengguna & Layanan Firebase', '02. User Accounts & Firebase Services', '02. Akaun Pengguna & Perkhidmatan Firebase', '02. उपयोगकर्ता खाते और Firebase सेवाएं', '02. Mga User Account at Serbisyo ng Firebase', '02. Tài khoản Người dùng & Dịch vụ Firebase'],
    ['03. Kebijakan Mata Uang Virtual', '03. Virtual Currency Policy', '03. Dasar Mata Wang Maya', '03. वर्चुअल करेंसी नीति', '03. Patakaran sa Virtual Currency', '03. Chính sách Tiền ảo'],
    ['03. Mata Uang Virtual Tidak Memiliki Nilai Tunai', '03. Virtual Currency Has No Cash Value', '03. Mata Wang Maya Tiada Nilai Tunai', '03. वर्चुअल करेंसी का कोई नकद मूल्य नहीं है', '03. Walang Tunay na Halagang Salapi ang Virtual Currency', '03. Tiền ảo Không có Giá trị Tiền mặt'],
    ['04. Survei TheoremReach Opsional', '04. Optional TheoremReach Surveys', '04. Tinjauan Pilihan TheoremReach', '04. वैकल्पिक TheoremReach सर्वेक्षण', '04. Opsyonal na mga Survey ng TheoremReach', '04. Khảo sát Tùy chọn TheoremReach'],
    ['04. Offer Pihak Ketiga Opsional & Survei TheoremReach', '04. Optional Third-Party Offers & TheoremReach Surveys', '04. Tawaran Pihak Ketiga Pilihan & Tinjauan TheoremReach', '04. वैकल्पिक तृतीय-पक्ष ऑफ़र और TheoremReach सर्वेक्षण', '04. Opsyonal na Third-Party Offer at Survey ng TheoremReach', '04. Ưu đãi Bên thứ ba Tùy chọn & Khảo sát TheoremReach'],
    ['05. Fair Play, Dilarang VPN / Bot / Multi-Akun', '05. Fair Play, No VPN / Bots / Multi-Accounts', '05. Permainan Adil, Tiada VPN / Bot / Pelbagai Akaun', '05. फ़ेयर प्ले, कोई VPN / बॉट्स / एकाधिक खाते नहीं', '05. Patas na Laro, Walang VPN / Bot / Maraming Account', '05. Chơi Công bằng, Cấm VPN / Bot / Nhiều Tài khoản'],
    ['05. Fair Play: Dilarang VPN, Proxy, Bot, atau Multi-Akun', '05. Fair Play: No VPN, Proxies, Bots, or Multiple Accounts', '05. Permainan Adil: Tiada VPN, Proksi, Bot, atau Pelbagai Akaun', '05. फ़ेयर प्ले: कोई VPN, प्रॉक्सी, बॉट्स या एकाधिक खाते नहीं', '05. Patas na Laro: Walang VPN, Proxy, Bot, o Maraming Account', '05. Chơi Công bằng: Cấm VPN, Proxy, Bot hoặc Nhiều Tài khoản'],
    ['06. Kontes & Event', '06. Contests & Events', '06. Peraduan & Acara', '06. प्रतियोगिताएं और कार्यक्रम', '06. Mga Paligsahan at Kaganapan', '06. Cuộc thi & Sự kiện'],
    ['06. Kontes Offers & Papan Peringkat', '06. Offers Contests & Leaderboards', '06. Peraduan Tawaran & Papan Kedudukan', '06. ऑफ़र प्रतियोगिताएं और लीडरबोर्ड', '06. Mga Paligsahan sa Offer at Leaderboard', '06. Cuộc thi Ưu đãi & Bảng xếp hạng'],
    ['07. Penafian & Kontak', '07. Disclaimer & Contact', '07. Penafian & Hubungi', '07. अस्वीकरण और संपर्क', '07. Pagtatatuwa at Pakikipag-ugnayan', '07. Tuyên bố Miễn trừ & Liên hệ'],
    ['07. Pembatasan Tanggung Jawab & Kontak', '07. Limitation of Liability & Contact', '07. Had Liabiliti & Hubungi', '07. दायित्व की सीमा और संपर्क', '07. Limitasyon ng Pananagutan at Pakikipag-ugnayan', '07. Giới hạn Trách nhiệm & Liên hệ'],
    ['Memproses pembayaran...', 'Processing payment...', 'Memproses pembayaran...', 'भुगतान प्रोसेस हो रहा है...', 'Pinoproseso ang pagbabayad...', 'Đang xử lý thanh toán...'],
    ['Mohon tunggu sebentar', 'Please wait a moment', 'Sila tunggu sebentar', 'कृपया थोड़ी देर प्रतीक्षा करें', 'Mangyaring maghintay sandali', 'Vui lòng đợi trong giây lát'],
    ['Verifikasi Akses Admin', 'Admin Access Verification', 'Pengesahan Akses Pentadbir', 'एडमिन एक्सेस सत्यापन', 'Pagberipika ng Admin Access', 'Xác minh Quyền Quản trị'],
    ['Memeriksa sesi login & otorisasi Owner...', 'Checking login session & Owner authorization...', 'Menyemak sesi log masuk & kebenaran Pemilik...', 'लॉगिन सत्र और ओनर प्राधिकरण की जांच हो रही है...', 'Sinusuri ang login session at pahintulot ng May-ari...', 'Đang kiểm tra phiên đăng nhập & quyền Chủ sở hữu...'],
    ['EsportBos Payment', 'EsportBos Payment', 'Pembayaran EsportBos', 'EsportBos भुगतान', 'Pagbabayad sa EsportBos', 'Thanh toán EsportBos'],

    // Common alerts/errors
    ['Email dan password wajib diisi!', 'Email and password are required!', 'E-mel dan kata laluan wajib diisi!', 'ईमेल और पासवर्ड आवश्यक हैं!', 'Kinakailangan ang email at password!', 'Vui lòng nhập đầy đủ email và mật khẩu!'],
    ['Semua field wajib diisi!', 'All fields are required!', 'Semua medan wajib diisi!', 'सभी फ़ील्ड आवश्यक हैं!', 'Kinakailangan ang lahat ng patlang!', 'Vui lòng điền đầy đủ các trường!'],
    ['Password minimal 6 karakter!', 'Password must be at least 6 characters!', 'Kata laluan sekurang-kurangnya 6 aksara!', 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए!', 'Ang password ay dapat may hindi bababa sa 6 na karakter!', 'Mật khẩu phải có ít nhất 6 ký tự!'],
    ['Registrasi berhasil! Silakan login.', 'Registration successful! Please log in.', 'Pendaftaran berjaya! Sila log masuk.', 'पंजीकरण सफल! कृपया लॉगिन करें।', 'Matagumpay ang pagpaparehistro! Mangyaring mag-login.', 'Đăng ký thành công! Vui lòng đăng nhập.'],
    ['Silakan selesaikan verifikasi captcha terlebih dahulu.', 'Please complete the captcha verification first.', 'Sila lengkapkan pengesahan captcha dahulu.', 'कृपया पहले कैप्चा सत्यापन पूरा करें।', 'Mangyaring tapusin muna ang captcha verification.', 'Vui lòng hoàn thành xác minh captcha trước.'],
    ['Verifikasi captcha gagal. Coba lagi.', 'Captcha verification failed. Please try again.', 'Pengesahan captcha gagal. Cuba lagi.', 'कैप्चा सत्यापन विफल रहा। पुनः प्रयास करें।', 'Nabigo ang pagberipika ng captcha. Subukan muli.', 'Xác minh captcha thất bại. Vui lòng thử lại.'],
    ['Gagal terhubung ke server, cek koneksi / buka di tab baru', 'Failed to connect to server, check connection / open in new tab', 'Gagal menyambung ke pelayan, semak sambungan / buka di tab baharu', 'सर्वर से कनेक्ट होने में विफल, कनेक्शन जांचें / नए टैब में खोलें', 'Nabigong kumonekta sa server, tingnan ang koneksyon / buksan sa bagong tab', 'Không thể kết nối máy chủ, hãy kiểm tra mạng hoặc mở ở tab mới'],
    ['Sebagian data gagal dimuat (cek koneksi). Silakan refresh halaman.', 'Some data failed to load. Please refresh the page.', 'Sebahagian data gagal dimuatkan. Sila muat semula halaman.', 'कुछ डेटा लोड होने में विफल रहा। कृपया पेज रीफ्रेश करें।', 'May ilang datos na nabigong i-load. Paki-refresh ang pahina.', 'Một số dữ liệu tải thất bại. Vui lòng tải lại trang.'],
    ['Akses halaman Admin ditolak. Hanya 3 email Owner resmi yang diizinkan mengakses menu Admin.', 'Admin access denied. Only the 3 official Owner emails are permitted.', 'Akses halaman Pentadbir ditolak. Hanya 3 e-mel Pemilik rasmi dibenarkan.', 'एडमिन पहुंच अस्वीकृत। केवल 3 आधिकारिक ओनर ईमेल की अनुमति है।', 'Tinanggihan ang pag-access ng Admin. Tanging ang 3 opisyal na email ng May-ari ang pinapayagan.', 'Từ chối truy cập Quản trị. Chỉ 3 email Chủ sở hữu chính thức mới được phép.'],
    ['Silakan login terlebih dahulu menggunakan akun Owner resmi untuk mengakses halaman Admin.', 'Please log in with an official Owner account to access Admin.', 'Sila log masuk dahulu menggunakan akaun Pemilik rasmi untuk mengakses Pentadbir.', 'एडमिन पेज खोलने के लिए कृपया आधिकारिक ओनर खाते से लॉगिन करें।', 'Mangyaring mag-login gamit ang opisyal na Owner account upang ma-access ang Admin.', 'Vui lòng đăng nhập bằng tài khoản Chủ sở hữu chính thức để truy cập Quản trị.'],

    // Additional UI / Sidebar / Dashboard / Gameplay / Legal / Admin strings
    ['Diamond:', 'Diamond:', 'Diamond:', 'डायमंड:', 'Diamond:', 'Diamond:'],
    ['Gold:', 'Gold:', 'Gold:', 'गोल्ड:', 'Gold:', 'Gold:'],
    ['Currency:', 'Currency:', 'Currency:', 'करेंसी:', 'Currency:', 'Currency:'],
    ['Pertandingan selanjutnya:', 'Next match:', 'Perlawanan seterusnya:', 'अगला मैच:', 'Susunod na laban:', 'Trận tiếp theo:'],
    ['Pertandingan Terakhir', 'Last Match', 'Perlawanan Terakhir', 'पिछला मैच', 'Huling Laban', 'Trận Gần nhất'],
    ['Pertandingan Selanjutnya', 'Next Match', 'Perlawanan Seterusnya', 'अगला मैच', 'Susunod na Laban', 'Trận Tiếp theo'],
    ['Kompetisi', 'Competition', 'Pertandingan', 'प्रतियोगिता', 'Kumpetisyon', 'Giải đấu'],
    ['Terbaru', 'Latest', 'Terkini', 'नवीनतम', 'Pinakabago', 'Mới nhất'],
    ['Kalender', 'Calendar', 'Kalendar', 'कैलेंडर', 'Kalendaryo', 'Lịch'],
    ['Memuat jadwal...', 'Loading schedule...', 'Memuatkan jadual...', 'शेड्यूल लोड हो रहा है...', 'Nilo-load ang iskedyul...', 'Đang tải lịch...'],
    ['Memuat data...', 'Loading data...', 'Memuatkan data...', 'डेटा लोड हो रहा है...', 'Nilo-load ang datos...', 'Đang tải dữ liệu...'],
    ['Baru', 'New', 'Baharu', 'नया', 'Bago', 'Mới'],
    ['Tim:', 'Team:', 'Pasukan:', 'टीम:', 'Koponan:', 'Đội:'],
    ['| Total Pemain:', '| Total Players:', '| Jumlah Pemain:', '| कुल खिलाड़ी:', '| Kabuuang Manlalaro:', '| Tổng Tuyển thủ:'],
    ['Latih Tim', 'Train Team', 'Latih Pasukan', 'टीम को प्रशिक्षित करें', 'Sanayin ang Koponan', 'Huấn luyện Đội'],
    ['Instruksi', 'Instructions', 'Arahan', 'निर्देश', 'Mga Tagubilin', 'Chỉ đạo'],
    ['Formasi:', 'Formation:', 'Formasi:', 'फ़ॉर्मेशन:', 'Pormasyon:', 'Đội hình:'],
    ['Reset', 'Reset', 'Tetap Semula', 'रीसेट', 'I-reset', 'Đặt lại'],
    ['Synergy', 'Synergy', 'Sinergi', 'तालमेल', 'Synergy', 'Gắn kết'],
    ['Pilih Pemain', 'Select Player', 'Pilih Pemain', 'खिलाड़ी चुनें', 'Pumili ng Manlalaro', 'Chọn Tuyển thủ'],
    ['Individual', 'Individual', 'Individu', 'व्यक्तिगत', 'Indibidwal', 'Cá nhân'],
    ['Tim', 'Team', 'Pasukan', 'टीम', 'Koponan', 'Đội'],
    ['Reset: 00:00 London', 'Reset: 00:00 London', 'Tetapan semula: 00:00 London', 'रीसेट: 00:00 लंदन', 'Reset: 00:00 London', 'Đặt lại: 00:00 London'],
    ['Isi Energi / Buff di Shop Konsumsi →', 'Refill Energy / Buffs in Consumables Shop →', 'Isi Tenaga / Buff di Kedai Penggunaan →', 'कंज्यूमेबल्स शॉप में ऊर्जा / बफ़ भरें →', 'Mag-refill ng Enerhiya / Buff sa Tindahan ng Konsumo →', 'Nạp Năng lượng / Buff tại Cửa hàng Tiêu hao →'],
    ['Hasil Pertandingan', 'Match Result', 'Keputusan Perlawanan', 'मैच परिणाम', 'Resulta ng Laban', 'Kết quả Trận đấu'],
    ['• Drain otomatis server:', '• Auto server drain:', '• Susut automatik pelayan:', '• ऑटो सर्वर क्षय:', '• Awtomatikong bawas sa server:', '• Tự động hao hụt từ máy chủ:'],
    ['• Konsumsi 1 Match harian:', '• Daily 1 Match cost:', '• Kos 1 Perlawanan harian:', '• दैनिक 1 मैच लागत:', '• Gastos ng 1 Laban bawat araw:', '• Tiêu hao 1 Trận hằng ngày:'],
    ['• Status Saldo Currency:', '• Currency Balance:', '• Status Baki Currency:', '• करेंसी शेष स्थिति:', '• Katayuan ng Balanse ng Currency:', '• Trạng thái Số dư Currency:'],
    ['Memuat buff aktif...', 'Loading active buffs...', 'Memuatkan buff aktif...', 'सक्रिय बफ़ लोड हो रहे हैं...', 'Nilo-load ang mga aktibong buff...', 'Đang tải buff đang bật...'],
    ['💪 Latihan Hari Ini:', '💪 Training Today:', '💪 Latihan Hari Ini:', '💪 आज का प्रशिक्षण:', '💪 Pagsasanay Ngayon:', '💪 Luyện tập Hôm nay:'],
    ['⚔️ Match Hari Ini:', '⚔️ Match Today:', '⚔️ Perlawanan Hari Ini:', '⚔️ आज का मैच:', '⚔️ Laban Ngayon:', '⚔️ Trận Hôm nay:'],
    ['Memuat jadwal makan...', 'Loading meal schedule...', 'Memuatkan jadual makan...', 'भोजन समय लोड हो रहा है...', 'Nilo-load ang iskedyul ng pagkain...', 'Đang tải lịch ăn...'],
    ['Beli stok untuk persiapan jadwal makan atau aktifkan Softdrink (6 jam) / Item Berat (12 jam).', 'Buy stock ahead of meal schedules or activate Softdrink (6 hours) / Heavy Item (12 hours).', 'Beli stok untuk persediaan jadual makan atau aktifkan Minuman Ringan (6 jam) / Item Berat (12 jam).', 'भोजन समय की तैयारी के लिए स्टॉक खरीदें या सॉफ्टड्रिंक (6 घंटे) / हेवी आइटम (12 घंटे) सक्रिय करें।', 'Bumili ng stock para sa iskedyul ng pagkain o i-activate ang Softdrink (6 oras) / Heavy Item (12 oras).', 'Mua dự trữ cho bữa ăn hoặc kích hoạt Nước ngọt (6 giờ) / Đồ ăn nặng (12 giờ).'],
    ['Waktu (London)', 'Time (London)', 'Masa (London)', 'समय (लंदन)', 'Oras (London)', 'Giờ (London)'],
    ['Event', 'Event', 'Acara', 'इवेंट', 'Kaganapan', 'Sự kiện'],
    ['Energi', 'Energy', 'Tenaga', 'ऊर्जा', 'Enerhiya', 'Năng lượng'],
    ['Skill', 'Skill', 'Kemahiran', 'कौशल', 'Skill', 'Kỹ năng'],
    ['Keterangan', 'Details', 'Butiran', 'विवरण', 'Mga Detalye', 'Chi tiết'],
    ['Upgrade', 'Upgrade', 'Naik Taraf', 'अपग्रेड', 'I-upgrade', 'Nâng cấp'],
    ['Pendapatan', 'Revenue', 'Pendapatan', 'राजस्व', 'Kita', 'Doanh thu'],
    ['Income/Match', 'Income/Match', 'Pendapatan/Perlawanan', 'आय/मैच', 'Kita/Laban', 'Thu nhập/Trận'],
    ['Saldo Saat Ini', 'Current Balance', 'Baki Semasa', 'वर्तमान शेष', 'Kasalukuyang Balanse', 'Số dư Hiện tại'],
    ['Level Baru:', 'New Level:', 'Tahap Baharu:', 'नया स्तर:', 'Bagong Antas:', 'Cấp Mới:'],
    ['Slot Sponsor:', 'Sponsor Slots:', 'Slot Penaja:', 'प्रायोजक स्लॉट:', 'Mga Slot ng Sponsor:', 'Suất Tài trợ:'],
    ['Peringkatmu:', 'Your Rank:', 'Kedudukan Anda:', 'आपकी रैंक:', 'Iyong Ranggo:', 'Hạng của bạn:'],
    ['Peringkatmu', 'Your Rank', 'Kedudukan Anda', 'आपकी रैंक', 'Iyong Ranggo', 'Hạng của bạn'],
    ['Skormu', 'Your Score', 'Skor Anda', 'आपका स्कोर', 'Iyong Iskor', 'Điểm của bạn'],
    ['Pilihan Dibuat', 'Picks Made', 'Pilihan Dibuat', 'किए गए चयन', 'Mga Pinili', 'Dự đoán Đã chọn'],
    ['Semua Pertandingan', 'All Matches', 'Semua Perlawanan', 'सभी मैच', 'Lahat ng Laban', 'Tất cả Trận đấu'],
    ['Pilihan', 'Pick', 'Pilihan', 'चयन', 'Pinili', 'Lựa chọn'],
    ['Semua', 'All', 'Semua', 'सभी', 'Lahat', 'Tất cả'],
    ['Pemasukan', 'Income', 'Pendapatan', 'आय', 'Kita', 'Thu nhập'],
    ['Pengeluaran', 'Expenses', 'Perbelanjaan', 'खर्च', 'Gastusin', 'Chi tiêu'],
    ['Exchange', 'Exchange', 'Pertukaran', 'विनिमय', 'Palitan', 'Quy đổi'],
    ['Riwayat Transaksi', 'Transaction History', 'Sejarah Transaksi', 'लेनदेन इतिहास', 'Kasaysayan ng Transaksyon', 'Lịch sử Giao dịch'],
    ['Level', 'Level', 'Tahap', 'स्तर', 'Antas', 'Cấp độ'],
    ['Max Potential:', 'Max Potential:', 'Potensi Maksimum:', 'अधिकतम क्षमता:', 'Pinakamataas na Potensyal:', 'Tiềm năng Tối đa:'],
    ['Basic', 'Basic', 'Asas', 'बेसिक', 'Basic', 'Cơ bản'],
    ['Referral & Masa Bakti', 'Referrals & Tenure', 'Rujukan & Tempoh', 'रेफ़रल और कार्यकाल', 'Referral at Termino', 'Giới thiệu & Thời hạn'],
    ['Total Komisi Referral:', 'Total Referral Commission:', 'Jumlah Komisen Rujukan:', 'कुल रेफ़रल कमीशन:', 'Kabuuang Komisyon sa Referral:', 'Tổng Hoa hồng Giới thiệu:'],
    ['Downline aktif:', 'Active downlines:', 'Downline aktif:', 'सक्रिय डाउनलाइन:', 'Mga aktibong downline:', 'Tuyến dưới hoạt động:'],
    ['• Kode Anda:', '• Your Code:', '• Kod Anda:', '• आपका कोड:', '• Iyong Code:', '• Mã của bạn:'],
    ['Referral Bagi Hasil & Masa Bakti', 'Revenue-Share Referrals & Tenure', 'Rujukan Perkongsian Hasil & Tempoh', 'रेवेन्यू-शेयर रेफ़रल और कार्यकाल', 'Referral sa Bahagi ng Kita at Termino', 'Giới thiệu Chia sẻ Doanh thu & Thời hạn'],
    ['Total Komisi Referral', 'Total Referral Commission', 'Jumlah Komisen Rujukan', 'कुल रेफ़रल कमीशन', 'Kabuuang Komisyon sa Referral', 'Tổng Hoa hồng Giới thiệu'],
    ['Downline Aktif (Terikat)', 'Active Downlines (Bound)', 'Downline Aktif (Terikat)', 'सक्रिय डाउनलाइन (बद्ध)', 'Aktibong Downline (Nakatali)', 'Tuyến dưới Hoạt động (Đã ràng buộc)'],
    ['Downline Lepas (FREE)', 'Released Downlines (FREE)', 'Downline Bebas (FREE)', 'मुक्त डाउनलाइन (FREE)', 'Malayang Downline (FREE)', 'Tuyến dưới Tự do (FREE)'],
    ['Total Transaksi Komisi', 'Total Commission Transactions', 'Jumlah Transaksi Komisen', 'कुल कमीशन लेनदेन', 'Kabuuang Transaksyon ng Komisyon', 'Tổng Giao dịch Hoa hồng'],
    ['Bonus', 'Bonus', 'Bonus', 'बोनस', 'Bonus', 'Thưởng'],
    ['VIP Badge', 'VIP Badge', 'Lencana VIP', 'VIP बैज', 'VIP Badge', 'Huy hiệu VIP'],
    ['Gambar QRIS DANA Bisnis belum dapat dimuat.', 'QRIS DANA Business image could not be loaded.', 'Imej QRIS DANA Perniagaan belum dapat dimuatkan.', 'QRIS DANA बिज़नेस छवि लोड नहीं हो सकी।', 'Hindi ma-load ang larawan ng QRIS DANA Business.', 'Không thể tải ảnh QRIS DANA Doanh nghiệp.'],
    ['Alamat Wallet Solana (SPL - USDT):', 'Solana Wallet Address (SPL - USDT):', 'Alamat Dompet Solana (SPL - USDT):', 'सोलाना वॉलेट पता (SPL - USDT):', 'Solana Wallet Address (SPL - USDT):', 'Địa chỉ Ví Solana (SPL - USDT):'],
    ['TXID (Transaction Hash)', 'TXID (Transaction Hash)', 'TXID (Transaction Hash)', 'TXID (ट्रांज़ैक्शन हैश)', 'TXID (Transaction Hash)', 'TXID (Mã giao dịch)'],
    ['Memuat riwayat...', 'Loading history...', 'Memuatkan sejarah...', 'इतिहास लोड हो रहा है...', 'Nilo-load ang kasaysayan...', 'Đang tải lịch sử...'],
    ['Masukkan TXID transaksi Solana (16-128 karakter alfanumerik)', 'Enter Solana transaction TXID (16-128 alphanumeric chars)', 'Masukkan TXID transaksi Solana (16-128 aksara alfanumerik)', 'सोलाना लेनदेन TXID दर्ज करें (16-128 अल्फ़ान्यूमेरिक अक्षर)', 'Ilagay ang Solana transaction TXID (16-128 alphanumeric chars)', 'Nhập TXID giao dịch Solana (16-128 ký tự chữ số)'],
    ['Tidak ada batasan', 'Unlimited', 'Tiada had', 'असीमित', 'Walang limitasyon', 'Không giới hạn'],

    // Admin Owner Dashboard UI
    ['MODE OWNER', 'OWNER MODE', 'MOD PEMILIK', 'ओनर मोड', 'OWNER MODE', 'CHẾ ĐỘ CHỦ SỞ HỮU'],
    ['Overview Global', 'Global Overview', 'Gambaran Keseluruhan Global', 'ग्लोबल अवलोकन', 'Pangkalahatang-ideya', 'Tổng quan Hệ thống'],
    ['Ekonomi & Withdraw', 'Economy & Withdraws', 'Ekonomi & Pengeluaran', 'अर्थव्यवस्था और निकासी', 'Ekonomiya at Withdraw', 'Kinh tế & Rút tiền'],
    ['Top-Up Queue', 'Top-Up Queue', 'Giliran Tambah Nilai', 'टॉप-अप कतार', 'Pila ng Top-Up', 'Hàng đợi Nạp tiền'],
    ['Manajemen User', 'User Management', 'Pengurusan Pengguna', 'उपयोगकर्ता प्रबंधन', 'Pamamahala ng User', 'Quản lý Người dùng'],
    ['Kontrol Market', 'Market Control', 'Kawalan Pasaran', 'मार्केट नियंत्रण', 'Kontrol sa Merkado', 'Kiểm soát Thị trường'],
    ['Sistem & Data', 'System & Data', 'Sistem & Data', 'सिस्टम और डेटा', 'Sistema at Datos', 'Hệ thống & Dữ liệu'],
    ['Kembali ke Game', 'Back to Game', 'Kembali ke Permainan', 'गेम पर वापस जाएं', 'Bumalik sa Laro', 'Quay lại Trò chơi'],
    ['Dashboard Owner', 'Owner Dashboard', 'Papan Pemuka Pemilik', 'ओनर डैशबोर्ड', 'Dashboard ng Owner', 'Bảng điều khiển Chủ sở hữu'],
    ['Server Status:', 'Server Status:', 'Status Pelayan:', 'सर्वर स्थिति:', 'Katayuan ng Server:', 'Trạng thái Máy chủ:'],
    ['ONLINE', 'ONLINE', 'DALAM TALIAN', 'ऑनलाइन', 'ONLINE', 'TRỰC TUYẾN'],
    ['Total User Terdaftar', 'Total Registered Users', 'Jumlah Pengguna Berdaftar', 'कुल पंजीकृत उपयोगकर्ता', 'Kabuuang Nakarehistrong User', 'Tổng Người dùng Đăng ký'],
    ['Total Gold Beredar', 'Total Circulating Gold', 'Jumlah Gold Beredar', 'कुल प्रचलित गोल्ड', 'Kabuuang Umiikot na Gold', 'Tổng Gold Lưu hành'],
    ['Total Match Dimainkan', 'Total Matches Played', 'Jumlah Perlawanan Dimainkan', 'कुल खेले गए मैच', 'Kabuuang Nilarong Laban', 'Tổng Trận đã Đấu'],
    ['Total Tim Aktif', 'Total Active Teams', 'Jumlah Pasukan Aktif', 'कुल सक्रिय टीमें', 'Kabuuang Aktibong Koponan', 'Tổng Đội Hoạt động'],
    ['Aktivitas Sistem Terbaru', 'Latest System Activity', 'Aktiviti Sistem Terkini', 'नवीनतम सिस्टम गतिविधि', 'Pinakabagong Aktibidad ng Sistema', 'Hoạt động Hệ thống Mới nhất'],
    ['Pusat Kontrol Ekonomi & Antrean Withdraw', 'Economy Control & Withdraw Queue', 'Pusat Kawalan Ekonomi & Giliran Pengeluaran', 'अर्थव्यवस्था नियंत्रण और निकासी कतार', 'Sentro ng Ekonomiya at Pila ng Withdraw', 'Trung tâm Kinh tế & Hàng đợi Rút tiền'],
    ['Semua Waktu', 'All Time', 'Sepanjang Masa', 'सभी समय', 'Lahat ng Oras', 'Mọi lúc'],
    ['Harian (24j)', 'Daily (24h)', 'Harian (24j)', 'दैनिक (24घं)', 'Araw-araw (24o)', 'Hằng ngày (24g)'],
    ['Mingguan (7h)', 'Weekly (7d)', 'Mingguan (7h)', 'साप्ताहिक (7दि)', 'Lingguhan (7a)', 'Hằng tuần (7n)'],
    ['Bulanan (30h)', 'Monthly (30d)', 'Bulanan (30h)', 'मासिक (30दि)', 'Buwanan (30a)', 'Hằng tháng (30n)'],
    ['Total Faucet (Uang Masuk)', 'Total Faucet (Inflow)', 'Jumlah Faucet (Aliran Masuk)', 'कुल फ़ॉसेट (आवक)', 'Kabuuang Faucet (Pumasok)', 'Tổng Nguồn Vào (Faucet)'],
    ['Total Sink (Uang Keluar)', 'Total Sink (Outflow)', 'Jumlah Sink (Aliran Keluar)', 'कुल सिंक (जावक)', 'Kabuuang Sink (Lumabas)', 'Tổng Tiêu hao (Sink)'],
    ['Net Emission (Masuk - Keluar)', 'Net Emission (In - Out)', 'Emisi Bersih (Masuk - Keluar)', 'शुद्ध उत्सर्जन (आवक - जावक)', 'Net Emission (Pasok - Labas)', 'Phát hành Ròng (Vào - Ra)'],
    ['Sink Coverage', 'Sink Coverage', 'Liputan Sink', 'सिंक कवरेज', 'Sakop ng Sink', 'Tỷ lệ Bù đắp Sink'],
    ['Menunggu data ledger...', 'Waiting for ledger data...', 'Menunggu data lejar...', 'लेजर डेटा की प्रतीक्षा है...', 'Naghihintay ng datos ng ledger...', 'Đang chờ dữ liệu sổ cái...'],
    ['Total Diamond Liability', 'Total Diamond Liability', 'Jumlah Liabiliti Diamond', 'कुल डायमंड देयता', 'Kabuuang Pananagutan sa Diamond', 'Tổng Nghĩa vụ Diamond'],
    ['Referral Gold Sink & Platform 5%', 'Referral Gold Sink & 5% Platform', 'Referral Gold Sink & Platform 5%', 'रेफ़रल गोल्ड सिंक और 5% प्लेटफ़ॉर्म', 'Referral Gold Sink at 5% Platform', 'Tiêu hao Gold Giới thiệu & 5% Nền tảng'],
    ['Rincian Faucet & Sink per Mata Uang', 'Faucet & Sink Breakdown by Currency', 'Butiran Faucet & Sink mengikut Mata Wang', 'मुद्रा के अनुसार फ़ॉसेट और सिंक विवरण', 'Detalye ng Faucet at Sink bawat Salapi', 'Chi tiết Faucet & Sink theo Tiền tệ'],
    ['Berdasarkan buku besar server (Ledger append-only) dan rate Economy v2.', 'Based on server append-only Ledger and Economy v2 rates.', 'Berdasarkan lejar pelayan (append-only) dan kadar Economy v2.', 'सर्वर लेजर (append-only) और Economy v2 दरों पर आधारित।', 'Batay sa server append-only Ledger at mga rate ng Economy v2.', 'Dựa trên Sổ cái máy chủ (chỉ ghi thêm) và tỷ giá Economy v2.'],
    ['Mata Uang', 'Currency', 'Mata Wang', 'मुद्रा', 'Salapi', 'Loại tiền'],
    ['Total Masuk (Ledger)', 'Total Inflow (Ledger)', 'Jumlah Masuk (Lejar)', 'कुल आवक (लेजर)', 'Kabuuang Pasok (Ledger)', 'Tổng Vào (Sổ cái)'],
    ['Total Keluar (Ledger)', 'Total Outflow (Ledger)', 'Jumlah Keluar (Lejar)', 'कुल जावक (लेजर)', 'Kabuuang Labas (Ledger)', 'Tổng Ra (Sổ cái)'],
    ['Selisih Bersih', 'Net Difference', 'Perbezaan Bersih', 'शुद्ध अंतर', 'Net na Pagkakaiba', 'Chênh lệch Ròng'],
    ['Saldo Beredar di Dompet', 'Circulating Wallet Balance', 'Baki Beredar di Dompet', 'वॉलेट में प्रचलित शेष', 'Umiikot na Balanse sa Wallet', 'Số dư Lưu hành trong Ví'],
    ['Memuat metrik ekonomi...', 'Loading economy metrics...', 'Memuatkan metrik ekonomi...', 'अर्थव्यवस्था मेट्रिक्स लोड हो रहे हैं...', 'Nilo-load ang mga sukatan ng ekonomiya...', 'Đang tải chỉ số kinh tế...'],
    ['Tabel Antrean Withdraw (Queue)', 'Withdraw Queue Table', 'Jadual Giliran Pengeluaran', 'निकासी कतार तालिका', 'Talaan ng Pila ng Withdraw', 'Bảng Hàng đợi Rút tiền'],
    ['Approve untuk menyelesaikan payout USDT, atau Reject untuk menolak & mengembalikan Diamond ke saldo pemain.', 'Approve to complete USDT payout, or Reject to decline & refund Diamonds to the player.', 'Luluskan untuk melengkapkan bayaran USDT, atau Tolak untuk memulangkan Diamond kepada pemain.', 'USDT भुगतान पूरा करने के लिए Approve करें, या अस्वीकार कर डायमंड वापस करने के लिए Reject करें।', 'I-Approve upang tapusin ang payout ng USDT, o I-Reject upang ibalik ang Diamond sa manlalaro.', 'Duyệt để hoàn tất trả thưởng USDT, hoặc Từ chối để hoàn lại Diamond cho người chơi.'],
    ['ID & Tanggal', 'ID & Date', 'ID & Tarikh', 'ID और तिथि', 'ID at Petsa', 'Mã & Ngày'],
    ['Akun & Dompet Tujuan', 'Account & Destination Wallet', 'Akaun & Dompet Tujuan', 'खाता और गंतव्य वॉलेट', 'Account at Patutunguhang Wallet', 'Tài khoản & Ví nhận'],
    ['Nominal Withdraw', 'Withdraw Amount', 'Jumlah Pengeluaran', 'निकासी राशि', 'Halaga ng Withdraw', 'Số lượng Rút'],
    ['Aksi Owner', 'Owner Action', 'Tindakan Pemilik', 'ओनर कार्रवाई', 'Aksyon ng Owner', 'Hành động Chủ sở hữu'],
    ['Memuat antrean withdraw...', 'Loading withdraw queue...', 'Memuatkan giliran pengeluaran...', 'निकासी कतार लोड हो रही है...', 'Nilo-load ang pila ng withdraw...', 'Đang tải hàng đợi rút tiền...'],
    ['Top 1% Balance (Pemain Saldo Terbesar)', 'Top 1% Balances (Highest Wealth Players)', 'Baki 1% Teratas (Pemain Baki Terbesar)', 'शीर्ष 1% शेष (सर्वाधिक बैलेंस वाले खिलाड़ी)', 'Top 1% Balanse (Pinakamataas na Pondo)', 'Top 1% Số dư (Người chơi Giàu nhất)'],
    ['Menghitung akun dengan total kekayaan setara Diamond terbesar...', 'Calculating accounts with highest Diamond-equivalent wealth...', 'Mengira akaun dengan jumlah kekayaan setara Diamond tertinggi...', 'डायमंड-समतुल्य सर्वाधिक संपत्ति वाले खातों की गणना हो रही है...', 'Kinakalkula ang mga account na may pinakamataas na katumbas na Diamond...', 'Đang tính các tài khoản có tổng tài sản quy đổi Diamond cao nhất...'],
    ['Rank', 'Rank', 'Kedudukan', 'रैंक', 'Ranggo', 'Hạng'],
    ['Akun / ID', 'Account / ID', 'Akaun / ID', 'खाता / ID', 'Account / ID', 'Tài khoản / ID'],
    ['Total Setara', 'Total Equivalent', 'Jumlah Setara', 'कुल समतुल्य', 'Kabuuang Katumbas', 'Tổng Quy đổi'],
    ['Porsi Kekayaan', 'Wealth Share', 'Bahagian Kekayaan', 'संपत्ति हिस्सा', 'Bahagi ng Yaman', 'Tỷ trọng Tài sản'],
    ['Memuat daftar Top 1% Balance...', 'Loading Top 1% Balance list...', 'Memuatkan senarai Baki 1% Teratas...', 'शीर्ष 1% शेष सूची लोड हो रही है...', 'Nilo-load ang listahan ng Top 1% Balance...', 'Đang tải danh sách Top 1% Số dư...'],
    ['Monitor Anti-Abuse (Bot, Multi-Akun & Hold)', 'Anti-Abuse Monitor (Bots, Multi-Account & Hold)', 'Pemantau Anti-Penyalahgunaan (Bot, Pelbagai Akaun & Hold)', 'एंटी-एब्यूज़ मॉनिटर (बॉट्स, मल्टी-अकाउंट और होल्ड)', 'Monitor ng Anti-Abuse (Bot, Maraming Account at Hold)', 'Giám sát Chống Gian lận (Bot, Đa tài khoản & Tạm giữ)'],
    ['Memantau akun yang ditandai oleh Anti-Bot Match, Anti Multi-Account KYC, dan Suspicious Hold.', 'Monitoring accounts flagged by Anti-Bot Match, Anti Multi-Account KYC, and Suspicious Hold.', 'Memantau akaun yang ditandai oleh Anti-Bot Match, Anti Multi-Account KYC, dan Suspicious Hold.', 'एंटी-बॉट मैच, एंटी मल्टी-अकाउंट KYC और संदिग्ध होल्ड द्वारा चिह्नित खातों की निगरानी।', 'Sinusubaybayan ang mga account na na-flag ng Anti-Bot Match, Anti Multi-Account KYC, at Suspicious Hold.', 'Theo dõi các tài khoản bị gắn cờ bởi Chống Bot, Chống Đa tài khoản KYC và Tạm giữ.'],
    ['Akun & Risk Score', 'Account & Risk Score', 'Akaun & Skor Risiko', 'खाता और जोखिम स्कोर', 'Account at Risk Score', 'Tài khoản & Điểm Rủi ro'],
    ['Jenis Pelanggaran', 'Violation Type', 'Jenis Pelanggaran', 'उल्लंघन का प्रकार', 'Uri ng Paglabag', 'Loại Vi phạm'],
    ['IP / Device Terakhir', 'Last IP / Device', 'IP / Peranti Terakhir', 'अंतिम IP / डिवाइस', 'Huling IP / Device', 'IP / Thiết bị Gần nhất'],
    ['Alasan & Catatan', 'Reason & Notes', 'Sebab & Nota', 'कारण और नोट्स', 'Dahilan at Mga Tala', 'Lý do & Ghi chú'],
    ['Tidak ada akun mencurigakan yang ditandai.', 'No suspicious accounts flagged.', 'Tiada akaun mencurigakan ditandai.', 'कोई संदिग्ध खाता चिह्नित नहीं है।', 'Walang kahina-hinalang account na naka-flag.', 'Không có tài khoản đáng ngờ nào bị gắn cờ.'],
    ['Antrean Verifikasi Top-Up Manual (Top-Up Queue)', 'Manual Top-Up Verification Queue', 'Giliran Pengesahan Tambah Nilai Manual', 'मैन्युअल टॉप-अप सत्यापन कतार', 'Pila ng Pagberipika ng Manual na Top-Up', 'Hàng đợi Xác minh Nạp tiền Thủ công'],
    ['Pending Saja', 'Pending Only', 'Menunggu Sahaja', 'केवल लंबित', 'Pending Lamang', 'Chỉ Đang chờ'],
    ['Daftar Request Top-Up (QRIS DANA Bisnis & Crypto USDT Solana)', 'Top-Up Requests List (QRIS DANA Business & Crypto USDT Solana)', 'Senarai Permintaan Tambah Nilai (QRIS DANA Perniagaan & Kripto USDT Solana)', 'टॉप-अप अनुरोध सूची (QRIS DANA बिज़नेस और क्रिप्टो USDT सोलाना)', 'Listahan ng mga Kahilingan sa Top-Up (QRIS DANA Business at Crypto USDT Solana)', 'Danh sách Yêu cầu Nạp tiền (QRIS DANA & Crypto USDT Solana)'],
    ['User ID & Akun', 'User ID & Account', 'ID Pengguna & Akaun', 'यूज़र ID और खाता', 'User ID at Account', 'User ID & Tài khoản'],
    ['Paket & Nominal', 'Package & Amount', 'Pakej & Jumlah', 'पैकेज और राशि', 'Pakete at Halaga', 'Gói & Số tiền'],
    ['Metode & Nomor Referensi / TXID', 'Method & Reference / TXID', 'Kaedah & Nombor Rujukan / TXID', 'विधि और संदर्भ संख्या / TXID', 'Paraan at Reference / TXID', 'Phương thức & Mã Tham chiếu / TXID'],
    ['Memuat antrean top-up...', 'Loading top-up queue...', 'Memuatkan giliran tambah nilai...', 'टॉप-अप कतार लोड हो रही है...', 'Nilo-load ang pila ng top-up...', 'Đang tải hàng đợi nạp tiền...'],
    ['Role', 'Role', 'Peranan', 'भूमिका', 'Tungkulin', 'Vai trò'],
    ['Aksi', 'Action', 'Tindakan', 'कार्रवाई', 'Aksyon', 'Thao tác'],
    ['Kontrol Transfer Market', 'Transfer Market Control', 'Kawalan Pasaran Pemindahan', 'ट्रांसफर मार्केट नियंत्रण', 'Kontrol ng Transfer Market', 'Kiểm soát Thị trường Chuyển nhượng'],
    ['Tambah Pemain ke Market Global', 'Add Player to Global Market', 'Tambah Pemain ke Pasaran Global', 'ग्लोबल मार्केट में खिलाड़ी जोड़ें', 'Magdagdag ng Manlalaro sa Global Market', 'Thêm Tuyển thủ vào Thị trường Toàn cầu'],
    ['Tambah ke Market', 'Add to Market', 'Tambah ke Pasaran', 'मार्केट में जोड़ें', 'Idagdag sa Merkado', 'Thêm vào Thị trường'],
    ['Reset Semua Isi Market', 'Reset All Market Listings', 'Tetap Semula Semua Senarai Pasaran', 'सभी मार्केट लिस्टिंग रीसेट करें', 'I-reset Lahat ng Listahan sa Merkado', 'Đặt lại Toàn bộ Thị trường'],
    ['Zona Bahaya (Danger Zone)', 'Danger Zone', 'Zon Bahaya', 'खतरनाक क्षेत्र (डेंजर ज़ोन)', 'Mapanganib na Sona (Danger Zone)', 'Vùng Nguy hiểm'],
    ['Tindakan di sini tidak dapat dibatalkan. Pastikan Anda tahu apa yang Anda lakukan.', 'Actions here cannot be undone. Make sure you know what you are doing.', 'Tindakan di sini tidak boleh dibuat asal. Pastikan anda tahu apa yang anda lakukan.', 'यहाँ की गई कार्रवाइयाँ पूर्ववत नहीं की जा सकतीं। सुनिश्चित करें कि आप जानते हैं आप क्या कर रहे हैं।', 'Hindi na maibabalik ang mga aksyon dito. Tiyaking alam mo ang iyong ginagawa.', 'Các thao tác tại đây không thể hoàn tác. Hãy chắc chắn bạn biết mình đang làm gì.'],
    ['Reset Data Pertandingan', 'Reset Match Data', 'Tetap Semula Data Perlawanan', 'मैच डेटा रीसेट करें', 'I-reset ang Datos ng Laban', 'Đặt lại Dữ liệu Trận đấu'],
    ['Menghapus semua riwayat match dan klasemen.', 'Deletes all match history and standings.', 'Memadam semua sejarah perlawanan dan kedudukan.', 'सभी मैच इतिहास और स्टैंडिंग हटाता है।', 'Binubura ang lahat ng kasaysayan ng laban at standings.', 'Xóa toàn bộ lịch sử trận đấu và bảng xếp hạng.'],
    ['Hapus Data Match', 'Delete Match Data', 'Padam Data Perlawanan', 'मैच डेटा हटाएं', 'Burahin ang Datos ng Laban', 'Xóa Dữ liệu Trận đấu'],
    ['Reset Total Ekonomi', 'Full Economy Reset', 'Tetap Semula Ekonomi Penuh', 'पूर्ण अर्थव्यवस्था रीसेट', 'Buong Pag-reset ng Ekonomiya', 'Đặt lại Toàn bộ Kinh tế'],
    ['Mengembalikan saldo keuangan ke saldo awal sesuai economy.config.json.', 'Resets financial balances back to initial values in economy.config.json.', 'Menetapkan semula baki kewangan kepada nilai awal dalam economy.config.json.', 'economy.config.json के अनुसार वित्तीय शेष को प्रारंभिक मान पर रीसेट करता है।', 'Ibinabalik ang mga balanse sa pananalapi sa paunang halaga sa economy.config.json.', 'Khôi phục số dư tài chính về giá trị ban đầu theo economy.config.json.'],
    ['Reset Ekonomi', 'Reset Economy', 'Tetap Semula Ekonomi', 'अर्थव्यवस्था रीसेट करें', 'I-reset ang Ekonomiya', 'Đặt lại Kinh tế'],
    ['NUKE SERVER (Factory Reset)', 'NUKE SERVER (Factory Reset)', 'TETAP SEMULA KILANG PELAYAN', 'संपूर्ण सर्वर रीसेट', 'NUKE SERVER (Factory Reset)', 'ĐẶT LẠI TOÀN BỘ MÁY CHỦ'],
    ['Menghapus SEMUA data game (User, Pemain, Market, dll).', 'Deletes ALL game data (Users, Players, Market, etc.).', 'Memadam SEMUA data permainan (Pengguna, Pemain, Pasaran, dll).', 'सभी गेम डेटा (उपयोगकर्ता, खिलाड़ी, मार्केट आदि) हटाता है।', 'Binubura ang LAHAT ng datos ng laro (User, Manlalaro, Merkado, atbp.).', 'Xóa TOÀN BỘ dữ liệu trò chơi (Người dùng, Tuyển thủ, Thị trường, v.v.).'],
    ['HAPUS SEMUA DATA', 'DELETE ALL DATA', 'PADAM SEMUA DATA', 'सभी डेटा हटाएं', 'BURAHIN ANG LAHAT NG DATOS', 'XÓA TẤT CẢ DỮ LIỆU'],
    ['Nama Pemain', 'Player Name', 'Nama Pemain', 'खिलाड़ी का नाम', 'Pangalan ng Manlalaro', 'Tên Tuyển thủ'],
    ['Harga (Gold)', 'Price (Gold)', 'Harga (Gold)', 'मूल्य (गोल्ड)', 'Presyo (Gold)', 'Giá (Gold)'],
    ['Deflasi / Sangat Sehat (Sink >= Faucet)', 'Deflationary / Very Healthy (Sink >= Faucet)', 'Deflasi / Sangat Sihat (Sink >= Faucet)', 'अपस्फीतिकारी / अत्यंत स्वस्थ (सिंक >= फ़ॉसेट)', 'Deflationary / Napakaayos (Sink >= Faucet)', 'Giảm phát / Rất Khỏe mạnh (Sink >= Faucet)'],
    ['Cukup Terkendali (Faucet > Sink)', 'Moderately Controlled (Faucet > Sink)', 'Terkawal Sederhana (Faucet > Sink)', 'मध्यम रूप से नियंत्रित (फ़ॉसेट > सिंक)', 'Medyo Kontrolado (Faucet > Sink)', 'Kiểm soát Tạm ổn (Faucet > Sink)'],
    ['Perlu Pengawasan Inflasi (Sink rendah)', 'Needs Inflation Watch (Low Sink)', 'Perlu Pantauan Inflasi (Sink rendah)', 'मुद्रास्फीति निगरानी आवश्यक (कम सिंक)', 'Kailangan Bantayan ang Implasyon (Mababang Sink)', 'Cần Theo dõi Lạm phát (Sink thấp)'],
    ['Belum ada transaksi faucet/sink pada periode ini', 'No faucet/sink transactions in this period yet', 'Belum ada transaksi faucet/sink pada tempoh ini', 'इस अवधि में अभी कोई फ़ॉसेट/सिंक लेनदेन नहीं है', 'Wala pang transaksyon ng faucet/sink sa panahong ito', 'Chưa có giao dịch faucet/sink trong giai đoạn này'],
    ['Belum ada user terdaftar.', 'No registered users yet.', 'Belum ada pengguna berdaftar.', 'अभी कोई पंजीकृत उपयोगकर्ता नहीं है।', 'Wala pang nakarehistrong user.', 'Chưa có người dùng đăng ký.'],
    ['Belum ada aktivitas match.', 'No match activity yet.', 'Belum ada aktiviti perlawanan.', 'अभी कोई मैच गतिविधि नहीं है।', 'Wala pang aktibidad ng laban.', 'Chưa có hoạt động trận đấu.'],
    ['Belum ada permintaan withdraw di antrean server.', 'No withdraw requests in server queue.', 'Belum ada permintaan pengeluaran di giliran pelayan.', 'सर्वर कतार में कोई निकासी अनुरोध नहीं है।', 'Wala pang kahilingan sa pag-withdraw sa pila ng server.', 'Chưa có yêu cầu rút tiền nào trong hàng đợi.'],
    ['Opsional: TX Hash / Catatan transfer', 'Optional: TX Hash / Transfer note', 'Pilihan: TX Hash / Nota pindahan', 'वैकल्पिक: TX हैश / ट्रांसफर नोट', 'Opsyonal: TX Hash / Tala sa paglipat', 'Tùy chọn: TX Hash / Ghi chú chuyển khoản'],
    ['Alasan penolakan (contoh: Alamat wallet tidak valid)', 'Rejection reason (e.g., Invalid wallet address)', 'Sebab penolakan (cth: Alamat dompet tidak sah)', 'अस्वीकृति का कारण (उदा: अमान्य वॉलेट पता)', 'Dahilan ng pagtanggi (hal: Hindi wastong wallet address)', 'Lý do từ chối (vd: Địa chỉ ví không hợp lệ)'],
    ['Alasan penolakan (mis: Bukti transfer tidak valid)', 'Rejection reason (e.g., Invalid transfer proof)', 'Sebab penolakan (cth: Bukti pindahan tidak sah)', 'अस्वीकृति का कारण (उदा: अमान्य ट्रांसफर प्रमाण)', 'Dahilan ng pagtanggi (hal: Hindi wastong patunay ng paglipat)', 'Lý do từ chối (vd: Chứng từ chuyển khoản không hợp lệ)'],
    ['Belum ada data dompet pemain.', 'No player wallet data yet.', 'Belum ada data dompet pemain.', 'अभी कोई खिलाड़ी वॉलेट डेटा नहीं है।', 'Wala pang datos ng wallet ng manlalaro.', 'Chưa có dữ liệu ví người chơi.'],

    // Legal pages: about.html, privacy.html, terms.html, privacy-policy.html, terms-of-service.html
    ['Diproduksi oleh Solok Studio • Ekosistem Web3 & Simulasi Strategi • Server Global Europe/London', 'Produced by Solok Studio • Web3 Ecosystem & Strategy Simulation • Global Server Europe/London', 'Diterbitkan oleh Solok Studio • Ekosistem Web3 & Simulasi Strategi • Pelayan Global Europe/London', 'Solok Studio द्वारा निर्मित • Web3 इकोसिस्टम और रणनीति सिमुलेशन • ग्लोबल सर्वर Europe/London', 'Ginawa ng Solok Studio • Web3 Ecosystem at Simulation ng Estratehiya • Global Server Europe/London', 'Sản xuất bởi Solok Studio • Hệ sinh thái Web3 & Mô phỏng Chiến thuật • Máy chủ Toàn cầu Europe/London'],
    ['Kami membangun permainan strategi jangka panjang di mana ketekunan taktik, kedisiplinan harian, dan kecerdasan mengelola anggaran klub jauh lebih menentukan daripada keberuntungan sesaat.', 'We build a long-term strategy game where tactical persistence, daily discipline, and smart club budgeting matter far more than fleeting luck.', 'Kami membina permainan strategi jangka panjang di mana ketekunan taktik, disiplin harian, dan kebijaksanaan mengurus bajet kelab jauh lebih menentukan berbanding nasib sementara.', 'हम एक दीर्घकालिक रणनीति गेम बनाते हैं जहाँ सामरिक दृढ़ता, दैनिक अनुशासन और क्लब बजट प्रबंधन क्षणिक भाग्य से कहीं अधिक मायने रखते हैं।', 'Bumubuo kami ng pangmatagalang larong estratehiya kung saan mas mahalaga ang disiplina sa taktika at matalinong pagbabadyet kaysa sa suwerte.', 'Chúng tôi xây dựng trò chơi chiến thuật dài hạn, nơi sự kiên trì chiến thuật, kỷ luật hằng ngày và khả năng quản lý ngân sách CLB quyết định tất cả.'],
    ['01 / VISI SOLOK STUDIO', '01 / SOLOK STUDIO VISION', '01 / VISI SOLOK STUDIO', '01 / SOLOK STUDIO विज़न', '01 / BISYON NG SOLOK STUDIO', '01 / TẦM NHÌN SOLOK STUDIO'],
    ['Ekonomi Bermain yang Berkelanjutan & Anti-Inflasi', 'Sustainable & Anti-Inflation Game Economy', 'Ekonomi Permainan Mampan & Anti-Inflasi', 'टिकाऊ और मुद्रास्फीति-रोधी गेम अर्थव्यवस्था', 'Napapanatili at Anti-Inflation na Ekonomiya ng Laro', 'Kinh tế Trò chơi Bền vững & Chống Lạm phát'],
    ['02 / WAKTU SERVER RESMI', '02 / OFFICIAL SERVER TIME', '02 / MASA PELAYAN RASMI', '02 / आधिकारिक सर्वर समय', '02 / OPISYAL NA ORAS NG SERVER', '02 / GIỜ MÁY CHỦ CHÍNH THỨC'],
    ['Kompetisi Adil Berpatokan Jam Server', 'Fair Competition Governed by Server Time', 'Pertandingan Adil Berpandukan Jam Pelayan', 'सर्वर समय पर आधारित निष्पक्ष प्रतिस्पर्धा', 'Patas na Kumpetisyon Batay sa Oras ng Server', 'Cạnh tranh Công bằng theo Giờ Máy chủ'],
    ['03 / ARSITEKTUR KEAMANAN', '03 / SECURITY ARCHITECTURE', '03 / SENI BINA KESELAMATAN', '03 / सुरक्षा आर्किटेक्चर', '03 / ARKITEKTURA NG SEGURIDAD', '03 / KIẾN TRÚC BẢO MẬT'],
    ['Infrastruktur Firebase & PostgreSQL Terverifikasi', 'Verified Firebase & PostgreSQL Infrastructure', 'Infrastruktur Firebase & PostgreSQL Disahkan', 'सत्यापित Firebase और PostgreSQL अवसंरचना', 'Beripikadong Imprastraktura ng Firebase at PostgreSQL', 'Hạ tầng Firebase & PostgreSQL Đã Xác thực'],
    ['04 / KOMUNITAS & REFERRAL', '04 / COMMUNITY & REFERRALS', '04 / KOMUNITI & RUJUKAN', '04 / समुदाय और रेफ़रल', '04 / KOMUNIDAD AT REFERRAL', '04 / CỘNG ĐỒNG & GIỚI THIỆU'],
    ['Tumbuh Bersama Lewat Jaringan Manajer', 'Grow Together Through Manager Networks', 'Berkembang Bersama Melalui Rangkaian Pengurus', 'प्रबंधक नेटवर्क के माध्यम से एक साथ बढ़ें', 'Sabay-sabay na Umunlad sa Pamamagitan ng Manager Network', 'Cùng Phát triển qua Mạng lưới Quản lý'],
    ['Melalui program Referral Masa Bakti 90 Hari, Lelang Referral berbasis Gold, Liga Prediksi, serta Transfer Market antar-manajer, setiap pemain dapat membangun jaringan manajemen klub yang saling mendukung tanpa merusak keseimbangan ekonomi utama.', 'Through our 90-Day Tenure Referral program, Gold-based Referral Auctions, Prediction League, and player Transfer Market, every manager can build a supportive club network without disrupting core economic balance.', 'Melalui program Rujukan Tempoh 90 Hari, Lelongan Rujukan berasaskan Gold, Liga Ramalan, serta Pasaran Pemindahan antara pengurus, setiap pemain dapat membina rangkaian kelab yang saling menyokong tanpa menjejaskan keseimbangan ekonomi utama.', 'हमारे 90-दिन के रेफ़रल कार्यक्रम, गोल्ड-आधारित रेफ़रल नीलामी, भविष्यवाणी लीग और ट्रांसफर मार्केट के माध्यम से हर खिलाड़ी मुख्य आर्थिक संतुलन बिगाड़े बिना एक मजबूत प्रबंधक नेटवर्क बना सकता है।', 'Sa pamamagitan ng aming 90-Day Tenure Referral program, Gold-based Referral Auctions, Prediction League, at Transfer Market, makakabuo ang bawat manlalaro ng nagtutulungang network nang hindi nasisira ang ekonomiya.', 'Thông qua chương trình Giới thiệu Thời hạn 90 Ngày, Đấu giá Giới thiệu bằng Gold, Giải Dự đoán và Thị trường Chuyển nhượng, mỗi người chơi có thể xây dựng mạng lưới hỗ trợ mà vẫn giữ cân bằng kinh tế.'],
    ['Ikuti lima langkah inti berikut untuk mengelola klub esports Anda dari nol hingga siap bersaing di papan atas liga.', 'Follow these five core steps to manage your esports club from scratch and compete at the top of the league.', 'Ikuti lima langkah teras berikut untuk mengurus kelab esports anda dari mula hingga bersaing di kelompok teratas liga.', 'शुरुआत से अपने ईस्पोर्ट्स क्लब को प्रबंधित करने और शीर्ष लीग में प्रतिस्पर्धा करने के लिए इन पांच मुख्य चरणों का पालन करें।', 'Sundin ang limang pangunahing hakbang na ito upang pamahalaan ang iyong esports club mula sa simula hanggang sa itaas ng liga.', 'Làm theo năm bước cốt lõi sau để quản lý CLB esports từ con số 0 đến nhóm dẫn đầu giải đấu.'],
    ['LANGKAH 01', 'STEP 01', 'LANGKAH 01', 'चरण 01', 'HAKBANG 01', 'BƯỚC 01'],
    ['Bangun Klub & Rekrut Skuad', 'Build Your Club & Recruit Squad', 'Bina Kelab & Rekrut Skuad', 'क्लब बनाएं और स्क्वाड भर्ती करें', 'Itayo ang Club at Mag-recruit ng Squad', 'Xây dựng CLB & Chiêu mộ Đội hình'],
    ['Daftar akun gratis dan tentukan nama klub Anda. Rekrut atau promosikan bibit pemain dari Akademi Muda, lalu lengkapi komposisi tim inti berisi 5 role utama beserta pelatih di menu Pemain & Tim Teknis.', 'Register a free account and choose your club name. Recruit or promote prospects from the Youth Academy, then complete your 5-role starting roster and coaching staff in Players & Technical Staff.', 'Daftar akaun percuma dan tentukan nama kelab anda. Rekrut atau naikkan bakat daripada Akademi Muda, kemudian lengkapkan barisan teras 5 peranan utama serta jurulatih di menu Pemain & Staf Teknikal.', 'मुफ़्त खाता पंजीकृत करें और अपने क्लब का नाम चुनें। यूथ अकादमी से खिलाड़ियों की भर्ती करें, फिर खिलाड़ी और तकनीकी स्टाफ मेनू में 5 मुख्य भूमिकाओं व कोच के साथ टीम पूरी करें।', 'Magrehistro ng libreng account at piliin ang pangalan ng club. Mag-recruit mula sa Youth Academy, pagkatapos ay buuin ang 5 pangunahing role at coaching staff sa Players at Technical Staff.', 'Đăng ký tài khoản miễn phí và đặt tên CLB. Chiêu mộ tài năng từ Học viện Trẻ, sau đó hoàn thiện đội hình 5 vị trí chính cùng huấn luyện viên ở mục Tuyển thủ & Đội ngũ Kỹ thuật.'],
    ['LANGKAH 02', 'STEP 02', 'LANGKAH 02', 'चरण 02', 'HAKBANG 02', 'BƯỚC 02'],
    ['Atur Taktik Sebelum Pukul 19:00 Server', 'Set Tactics Before 19:00 Server Time', 'Atur Taktik Sebelum Jam 19:00 Pelayan', '19:00 सर्वर समय से पहले रणनीति सेट करें', 'Itakda ang Taktika Bago ang 19:00 Server Time', 'Thiết lập Chiến thuật Trước 19:00 Giờ Máy chủ'],
    ['Buka halaman Taktik untuk menyusun formasi, gaya bermain, dan peran tiap pemain. Pastikan strategi selesai sebelum penguncian otomatis 1 jam menjelang match harian pukul 20:00 waktu server London.', 'Open the Tactics page to configure formation, play style, and player roles. Make sure your strategy is saved before the automatic lock 1 hour prior to the daily 20:00 London server match.', 'Buka halaman Taktik untuk menyusun formasi, gaya permainan, dan peranan setiap pemain. Pastikan strategi selesai sebelum penguncian automatik 1 jam menjelang perlawanan harian jam 20:00 masa pelayan London.', 'फ़ॉर्मेशन, खेल शैली और खिलाड़ी की भूमिकाएं सेट करने के लिए रणनीति पेज खोलें। सुनिश्चित करें कि दैनिक 20:00 लंदन मैच से 1 घंटे पहले स्वचालित लॉक से पहले रणनीति सहेजी गई हो।', 'Buksan ang pahina ng Taktika upang ayusin ang pormasyon at papel ng bawat manlalaro. Tiyaking naka-save ito bago ang awtomatikong lock 1 oras bago ang 20:00 London match.', 'Mở trang Chiến thuật để sắp xếp đội hình, lối chơi và vai trò từng tuyển thủ. Hãy hoàn tất trước khi hệ thống tự khóa lúc 19:00 (1 giờ trước trận đấu 20:00 giờ London).'],
    ['LANGKAH 03', 'STEP 03', 'LANGKAH 03', 'चरण 03', 'HAKBANG 03', 'BƯỚC 03'],
    ['Jaga Energi & Penuhi Jadwal Makan', 'Maintain Energy & Meet Meal Schedules', 'Jaga Tenaga & Penuhi Jadual Makan', 'ऊर्जा बनाए रखें और भोजन समय पूरा करें', 'Panatilihin ang Enerhiya at Sundin ang Oras ng Pagkain', 'Giữ Năng lượng & Hoàn thành Lịch Ăn'],
    ['Energi berkurang 2% tiap jam. Perhatikan notifikasi pengingat 1 jam sebelum jadwal Snack (00:00), Breakfast (06:00), Lunch (12:00), dan Dinner (18:00), lalu beli paket makanan atau Softdrink/Item Berat di Shop Konsumsi.', 'Energy drains 2% every hour. Watch for reminder notifications 1 hour before Snack (00:00), Breakfast (06:00), Lunch (12:00), and Dinner (18:00), and buy meal packs or Softdrinks/Heavy Items in the Consumables Shop.', 'Tenaga berkurang 2% setiap jam. Perhatikan pemberitahuan peringatan 1 jam sebelum jadual Snek (00:00), Sarapan (06:00), Makan Tengah Hari (12:00), dan Makan Malam (18:00), kemudian beli pek makanan atau Minuman Ringan/Item Berat di Kedai Penggunaan.', 'ऊर्जा हर घंटे 2% कम होती है। स्नैक (00:00), नाश्ता (06:00), दोपहर का भोजन (12:00), और रात के भोजन (18:00) से 1 घंटे पहले रिमाइंडर देखें और कंज्यूमेबल्स शॉप से भोजन या बफ़ खरीदें।', 'Bumababa ang enerhiya ng 2% bawat oras. Bantayan ang paalala 1 oras bago ang Snack (00:00), Breakfast (06:00), Lunch (12:00), at Dinner (18:00), at bumili sa Tindahan ng Konsumo.', 'Năng lượng giảm 2% mỗi giờ. Chú ý thông báo nhắc trước 1 tiếng cho Snack (00:00), Bữa sáng (06:00), Bữa trưa (12:00) và Bữa tối (18:00), rồi mua đồ ăn hoặc Buff tại Cửa hàng Tiêu hao.'],
    ['LANGKAH 04', 'STEP 04', 'LANGKAH 04', 'चरण 04', 'HAKBANG 04', 'BƯỚC 04'],
    ['Jalankan Latihan & Match Harian', 'Run Daily Training & Matches', 'Jalankan Latihan & Perlawanan Harian', 'दैनिक प्रशिक्षण और मैच चलाएं', 'Isagawa ang Araw-araw na Pagsasanay at Laban', 'Tập luyện & Thi đấu Hằng ngày'],
    ['Setiap hari Anda dapat melakukan 1 sesi Latihan (+1 skill agar tidak turun -1/hari) dan 1 Pertandingan utama berhadiah 1.000 Currency. Pastikan energi tim mencukupi (10%–20% per match).', 'Every day you can run 1 Training session (+1 skill to avoid -1/day decay) and 1 main Match rewarding 1,000 Currency. Ensure sufficient team energy (10%–20% per match).', 'Setiap hari anda boleh menjalankan 1 sesi Latihan (+1 kemahiran untuk mengelak susut -1/hari) dan 1 Perlawanan utama berhadiah 1,000 Currency. Pastikan tenaga pasukan mencukupi (10%–20% setiap perlawanan).', 'हर दिन आप 1 प्रशिक्षण सत्र (+1 कौशल) और 1,000 करेंसी पुरस्कार वाला 1 मुख्य मैच खेल सकते हैं। सुनिश्चित करें कि टीम की ऊर्जा पर्याप्त हो (10%–20% प्रति मैच)।', 'Bawat araw maaari kang mag-1 Training session (+1 skill) at 1 pangunahing Laban na may 1,000 Currency na premyo. Tiyaking sapat ang enerhiya ng koponan (10%–20% bawat laban).', 'Mỗi ngày bạn có thể tập 1 buổi (+1 kỹ năng để tránh bị trừ -1/ngày) và đấu 1 trận chính nhận thưởng 1.000 Currency. Hãy đảm bảo đội có đủ năng lượng (10%–20% mỗi trận).'],
    ['LANGKAH 05', 'STEP 05', 'LANGKAH 05', 'चरण 05', 'HAKBANG 05', 'BƯỚC 05'],
    ['Kelola Finansial, Market & Withdraw', 'Manage Finances, Market & Withdraw', 'Urus Kewangan, Pasaran & Pengeluaran', 'वित्त, मार्केट और निकासी प्रबंधित करें', 'Pamahalaan ang Pananalapi, Merkado at Withdraw', 'Quản lý Tài chính, Thị trường & Rút tiền'],
    ['Putar hasil Currency untuk biaya operasional atau konversi melalui Financial Market menuju Gold dan Diamond. Setelah akun berusia minimal 90 hari, lolos verifikasi KYC, dan mencapai 25 Diamond, Anda dapat mengajukan withdraw resmi.', 'Reinvest your Currency for club operations or convert it via Financial Market into Gold and Diamond. Once your account is at least 90 days old, passes KYC verification, and holds 25 Diamond, you may submit an official withdraw request.', 'Pusingkan hasil Currency untuk kos operasi atau tukar melalui Pasaran Kewangan kepada Gold dan Diamond. Setelah akaun berusia sekurang-kurangnya 90 hari, lulus pengesahan KYC, dan mencapai 25 Diamond, anda boleh memohon pengeluaran rasmi.', 'परिचालन लागत के लिए करेंसी का उपयोग करें या फ़ाइनेंशियल मार्केट के माध्यम से गोल्ड और डायमंड में बदलें। खाता 90 दिन पुराना होने, KYC सत्यापन और 25 डायमंड पूरे होने पर आप आधिकारिक निकासी का अनुरोध कर सकते हैं।', 'Gamitin ang Currency sa operasyon ng club o ipalit sa Financial Market tungo sa Gold at Diamond. Kapag umabot na ng 90 araw ang account, pasado sa KYC, at may 25 Diamond, maaari ka nang mag-withdraw.', 'Sử dụng Currency cho chi phí vận hành hoặc quy đổi qua Thị trường Tài chính sang Gold và Diamond. Khi tài khoản đủ 90 ngày, hoàn thành KYC và có tối thiểu 25 Diamond, bạn có thể gửi yêu cầu rút tiền.'],

    // privacy.html & terms.html plain strings missing Indonesian translations
    ['Kebijakan Privasi ini menjelaskan bagaimana EsportBos dan Solok Studio mengumpulkan, menggunakan, menyimpan, dan melindungi informasi saat Anda memainkan game simulasi manajemen klub esports gratis kami.', 'This Privacy Policy describes how EsportBos and Solok Studio collect, use, store, and protect information when you play our free-to-play esports club simulation game.', 'Dasar Privasi ini menerangkan bagaimana EsportBos dan Solok Studio mengumpul, mengguna, menyimpan, dan melindungi maklumat apabila anda bermain permainan simulasi kelab esports percuma kami.', 'यह गोपनीयता नीति बताती है कि जब आप हमारा निःशुल्क ईस्पोर्ट्स क्लब सिमुलेशन गेम खेलते हैं तो EsportBos और Solok Studio जानकारी कैसे एकत्र, उपयोग, संग्रहीत और सुरक्षित करते हैं।', 'Inilalarawan ng Patakaran sa Privacy na ito kung paano kinokolekta, ginagamit, iniimbak, at pinoprotektahan ng EsportBos at Solok Studio ang impormasyon kapag nilalaro mo ang aming libreng esports club simulation game.', 'Chính sách Bảo mật này mô tả cách EsportBos và Solok Studio thu thập, sử dụng, lưu trữ và bảo vệ thông tin khi bạn chơi trò chơi mô phỏng câu lạc bộ esports miễn phí của chúng tôi.'],
    ['Dengan mengakses atau memainkan EsportBos, game simulasi manajemen esports gratis yang dioperasikan oleh Solok Studio, Anda setuju untuk mematuhi Syarat & Ketentuan ini serta Kebijakan Privasi kami.', 'By accessing or playing EsportBos, a free-to-play esports management simulation operated by Solok Studio, you agree to comply with these Terms of Service and our Privacy Policy.', 'Dengan mengakses atau bermain EsportBos, simulasi pengurusan esports percuma yang dikendalikan oleh Solok Studio, anda bersetuju untuk mematuhi Syarat Perkhidmatan ini dan Dasar Privasi kami.', 'Solok Studio द्वारा संचालित निःशुल्क ईस्पोर्ट्स प्रबंधन सिमुलेशन EsportBos तक पहुँचने या खेलने से, आप इन सेवा की शर्तों और हमारी गोपनीयता नीति का पालन करने के लिए सहमत होते हैं।', 'Sa pag-access o paglalaro ng EsportBos, isang libreng esports management simulation na pinamamahalaan ng Solok Studio, sumasang-ayon kang sumunod sa Mga Tuntunin ng Serbisyo na ito at sa aming Patakaran sa Privacy.', 'Bằng việc truy cập hoặc chơi EsportBos, trò chơi mô phỏng quản lý esports miễn phí do Solok Studio vận hành, bạn đồng ý tuân thủ Điều khoản Dịch vụ này và Chính sách Bảo mật của chúng tôi.'],
    ['Roster tim, taktik, log latihan, hasil pertandingan, status energi, serta saldo virtual Currency / Gold / Diamond.', 'Team roster, tactics, training logs, match results, energy state, and virtual Currency / Gold / Diamond balances.', 'Senarai pasukan, taktik, log latihan, keputusan perlawanan, status tenaga, dan baki Currency / Gold / Diamond maya.', 'टीम रोस्टर, रणनीति, प्रशिक्षण लॉग, मैच परिणाम, ऊर्जा स्थिति, और वर्चुअल करेंसी / गोल्ड / डायमंड शेष।', 'Roster ng koponan, taktika, mga log ng pagsasanay, resulta ng laban, estado ng enerhiya, at balanse ng virtual Currency / Gold / Diamond.', 'Đội hình, chiến thuật, nhật ký tập luyện, kết quả trận đấu, trạng thái năng lượng và số dư Currency / Gold / Diamond ảo.'],
    ['Alamat IP, user-agent browser, dan pengenal perangkat yang digunakan khusus untuk pemeriksaan keamanan, anti-bot, serta pencegahan VPN atau penyalahgunaan multi-akun.', 'IP address, browser user-agent, and device identifiers used strictly for security checks, anti-bot enforcement, and preventing VPN or multi-account abuse.', 'Alamat IP, ejen pengguna pelayar, dan pengecam peranti yang digunakan khas untuk semakan keselamatan, penguatkuasaan anti-bot, dan mencegah penyalahgunaan VPN atau pelbagai akaun.', 'IP पता, ब्राउज़र यूज़र-एजेंट, और डिवाइस पहचानकर्ता जिनका उपयोग केवल सुरक्षा जांच, एंटी-बॉट प्रवर्तन, और VPN या एकाधिक खाता दुरुपयोग को रोकने के लिए किया जाता है।', 'IP address, browser user-agent, at mga device identifier na mahigpit na ginagamit para sa pagsusuri sa seguridad, anti-bot, at pag-iwas sa pang-aabuso gamit ang VPN o maraming account.', 'Địa chỉ IP, user-agent trình duyệt và mã nhận dạng thiết bị chỉ dùng cho kiểm tra bảo mật, chống bot và ngăn chặn gian lận VPN hoặc nhiều tài khoản.'],
    ['Anda dapat meminta akses, perbaikan, atau penghapusan data akun Anda kapan saja dengan menghubungi email dukungan kami. EsportBos tidak ditujukan untuk anak di bawah usia 13 tahun, dan kami tidak secara sadar mengumpulkan informasi pribadi dari anak di bawah 13 tahun.', "You may request access to, correction of, or deletion of your account data at any time by contacting our support email. EsportBos is not intended for children under the age of 13, and we do not knowingly collect personal information from children under 13.", 'Anda boleh meminta akses, pembetulan, atau pemadaman data akaun anda pada bila-bila masa dengan menghubungi e-mel sokongan kami. EsportBos tidak ditujukan untuk kanak-kanak di bawah umur 13 tahun, dan kami tidak mengumpul maklumat peribadi kanak-kanak di bawah 13 tahun dengan sengaja.', 'आप हमारे सहायता ईमेल पर संपर्क करके किसी भी समय अपने खाता डेटा तक पहुंच, सुधार या हटाने का अनुरोध कर सकते हैं। EsportBos 13 वर्ष से कम आयु के बच्चों के लिए नहीं है, और हम जानबूझकर 13 वर्ष से कम आयु के बच्चों से व्यक्तिगत जानकारी एकत्र नहीं करते हैं।', 'Maaari kang humiling ng access, pagwawasto, o pagtanggal ng datos ng iyong account anumang oras sa pamamagitan ng pakikipag-ugnayan sa aming support email. Ang EsportBos ay hindi nakalaan para sa mga batang wala pang 13 taong gulang, at hindi kami sinasadyang nangongolekta ng personal na impormasyon mula sa kanila.', 'Bạn có thể yêu cầu truy cập, chỉnh sửa hoặc xóa dữ liệu tài khoản bất cứ lúc nào bằng cách liên hệ email hỗ trợ của chúng tôi. EsportBos không dành cho trẻ em dưới 13 tuổi và chúng tôi không cố ý thu thập thông tin cá nhân từ trẻ em dưới 13 tuổi.'],
    ['Hadiah untuk survei yang selesai dikreditkan hanya setelah konfirmasi terverifikasi dari mitra offer.', 'Rewards for completed surveys are credited only after verified confirmation from the offer partner.', 'Ganjaran untuk tinjauan yang selesai dikreditkan hanya selepas pengesahan daripada rakan tawaran.', 'पूर्ण किए गए सर्वेक्षणों के पुरस्कार ऑफ़र भागीदार से सत्यापित पुष्टि के बाद ही क्रेडिट किए जाते हैं।', 'Ang mga premyo para sa natapos na survey ay ikredito lamang pagkatapos ng beripikadong kumpirmasyon mula sa offer partner.', 'Phần thưởng khảo sát chỉ được cộng sau khi có xác nhận hợp lệ từ đối tác ưu đãi.'],
    ['Jika mitra offer membatalkan atau menyatakan respons survei tidak valid karena jawaban tidak konsisten atau kecurangan, hadiah Currency virtual yang sesuai dapat ditarik kembali dari akun Anda.', 'If an offer partner reverses or invalidates a survey response due to inconsistent answers or fraud, the corresponding virtual Currency reward may be deducted from your account.', 'Jika rakan tawaran membatalkan respons tinjauan kerana jawapan tidak konsisten atau penipuan, ganjaran Currency maya yang berkaitan boleh ditolak daripada akaun anda.', 'यदि कोई ऑफ़र भागीदार असंगत उत्तरों या धोखाधड़ी के कारण सर्वे प्रतिक्रिया को अमान्य करता है, तो संबंधित वर्चुअल करेंसी पुरस्कार आपके खाते से काटा जा सकता है।', 'Kung binawi o pinawalang-bisa ng offer partner ang sagot dahil sa hindi tugmang sagot o panloloko, maaaring ibawas sa iyong account ang katumbas na Currency.', 'Nếu đối tác ưu đãi hủy hoặc vô hiệu hóa câu trả lời khảo sát do gian lận hoặc thiếu nhất quán, phần thưởng Currency tương ứng có thể bị trừ khỏi tài khoản.'],
    ['60% dari pembayaran mitra offer digunakan untuk infrastruktur platform, biaya server, pemeliharaan domain, dan pengembangan game berkelanjutan.', '60% of offer partner payouts go toward platform infrastructure, server costs, domain maintenance, and ongoing game development.', '60% daripada bayaran rakan tawaran disalurkan kepada infrastruktur platform, kos pelayan, penyelenggaraan domain, dan pembangunan permainan berterusan.', 'ऑफ़र भागीदार भुगतान का 60% प्लेटफ़ॉर्म अवसंरचना, सर्वर लागत, डोमेन रखरखाव और निरंतर गेम विकास में जाता है।', '60% ng bayad mula sa offer partner ay napupunta sa imprastraktura ng platform, gastos sa server, domain, at patuloy na pagpapaunlad ng laro.', '60% doanh thu từ đối tác ưu đãi được dùng cho hạ tầng nền tảng, chi phí máy chủ, duy trì tên miền và phát triển trò chơi.'],
    ['Untuk menjaga kompetisi, offer, dan papan peringkat tetap adil bagi semua orang, tindakan berikut dilarang keras:', 'To keep competitions, offers, and leaderboards fair for everyone, the following actions are strictly prohibited:', 'Untuk memastikan pertandingan, tawaran, dan papan kedudukan kekal adil untuk semua, tindakan berikut adalah dilarang keras:', 'प्रतियोगिताओं, ऑफ़र और लीडरबोर्ड को सभी के लिए निष्पक्ष रखने हेतु, निम्नलिखित कार्य सख्त वर्जित हैं:', 'Upang mapanatiling patas ang mga kumpetisyon, offer, at leaderboard para sa lahat, mahigpit na ipinagbabawal ang mga sumusunod:', 'Để giữ các cuộc thi, ưu đãi và bảng xếp hạng công bằng cho mọi người, nghiêm cấm các hành vi sau:'],
    ['EsportBos dapat mengadakan Kontes Offers berkala setiap 15 hari mulai tanggal 1 dan 15 setiap bulan. Hanya penyelesaian offer yang sah dan tidak dibatalkan selama periode kontes aktif yang dihitung ke peringkat. Peserta yang kedapatan menggunakan VPN, bot, atau multi-akun akan didiskualifikasi.', 'EsportBos may host periodic 15-day Offers Contests starting on the 1st and 15th of each month. Only valid, non-reversed offer completions recorded during the active contest period count toward rankings. Any participant caught using VPNs, bots, or multiple accounts will be disqualified.', 'EsportBos boleh menganjurkan Peraduan Tawaran 15 hari berkala bermula pada 1hb dan 15hb setiap bulan. Hanya tawaran sah yang direkodkan sepanjang tempoh aktif dikira dalam kedudukan. Peserta yang didapati menggunakan VPN, bot, atau pelbagai akaun akan dibatalkan penyertaan.', 'EsportBos हर महीने की 1 और 15 तारीख से 15-दिवसीय ऑफ़र प्रतियोगिताएं आयोजित कर सकता है। केवल सक्रिय अवधि के दौरान दर्ज मान्य ऑफ़र ही रैंकिंग में गिने जाएंगे। VPN, बॉट्स या एकाधिक खाते का उपयोग करने वाले प्रतिभागी अयोग्य घोषित किए जाएंगे।', 'Maaaring magdaos ang EsportBos ng 15-araw na Offers Contest tuwing ika-1 at ika-15 ng buwan. Tanging mga wastong offer sa aktibong panahon ang bibilangin. Aalisin ang sinumang gumamit ng VPN, bot, o maraming account.', 'EsportBos có thể tổ chức Cuộc thi Ưu đãi định kỳ 15 ngày từ ngày 1 và ngày 15 hằng tháng. Chỉ các lượt hoàn thành hợp lệ mới được tính xếp hạng. Mọi hành vi dùng VPN, bot hoặc nhiều tài khoản sẽ bị loại.'],
    ['EsportBos disediakan sebagaimana adanya ("as is" dan "as available") tanpa jaminan apa pun. Solok Studio dapat memperbarui atau mengubah fitur, kontes, maupun Syarat & Ketentuan ini kapan saja.', 'EsportBos is provided on an "as is" and "as available" basis without warranties of any kind. Solok Studio may update or modify features, contests, or these Terms of Service at any time.', 'EsportBos disediakan seadanya ("as is" dan "as available") tanpa sebarang jaminan. Solok Studio boleh mengemas kini atau mengubah ciri, peraduan, atau Syarat Perkhidmatan ini pada bila-bila masa.', 'EsportBos बिना किसी वारंटी के "जैसा है" और "जैसा उपलब्ध है" के आधार पर प्रदान किया जाता है। Solok Studio किसी भी समय सुविधाओं, प्रतियोगिताओं या इन शर्तों को अपडेट कर सकता है।', 'Ibinibigay ang EsportBos nang "as is" at "as available" nang walang anumang garantiya. Maaaring baguhin ng Solok Studio ang mga feature, paligsahan, o Mga Tuntuning ito anumang oras.', 'EsportBos được cung cấp theo nguyên trạng ("as is" và "as available") không kèm bảo đảm nào. Solok Studio có thể cập nhật hoặc thay đổi tính năng, cuộc thi hay Điều khoản này bất cứ lúc nào.'],

    // privacy-policy.html & terms-of-service.html headings, TOC, labels, plain paragraphs
    ['Daftar Isi Kebijakan Privasi', 'Privacy Policy Table of Contents', 'Isi Kandungan Dasar Privasi', 'गोपनीयता नीति विषय-सूची', 'Talaan ng Nilalaman ng Patakaran sa Privacy', 'Mục lục Chính sách Bảo mật'],
    ['Daftar Isi Syarat dan Ketentuan', 'Terms of Service Table of Contents', 'Isi Kandungan Syarat Perkhidmatan', 'सेवा की शर्तें विषय-सूची', 'Talaan ng Nilalaman ng Mga Tuntunin', 'Mục lục Điều khoản Dịch vụ'],
    ['Dokumen ini menjelaskan bagaimana EsportBos dan Solok Studio mengumpulkan, memproses, menyimpan, serta melindungi data pribadi Anda saat mengakses situs web maupun bermain di dalam ekosistem simulasi manajemen klub esports kami.', 'This document explains how EsportBos and Solok Studio collect, process, store, and protect your personal data when accessing our website or playing inside our esports club management simulation ecosystem.', 'Dokumen ini menerangkan bagaimana EsportBos dan Solok Studio mengumpul, memproses, menyimpan, serta melindungi data peribadi anda apabila mengakses laman web atau bermain dalam ekosistem simulasi pengurusan kelab esports kami.', 'यह दस्तावेज़ बताता है कि जब आप हमारी वेबसाइट तक पहुँचते हैं या हमारे ईस्पोर्ट्स क्लब प्रबंधन सिमुलेशन में खेलते हैं तो EsportBos और Solok Studio आपके व्यक्तिगत डेटा को कैसे एकत्र, संसाधित, संग्रहीत और सुरक्षित करते हैं।', 'Ipinapaliwanag ng dokumentong ito kung paano kinokolekta, pinoproseso, iniimbak, at pinoprotektahan ng EsportBos at Solok Studio ang iyong personal na datos kapag naglalaro sa aming esports simulation ecosystem.', 'Tài liệu này giải thích cách EsportBos và Solok Studio thu thập, xử lý, lưu trữ và bảo vệ dữ liệu cá nhân của bạn khi truy cập trang web hoặc chơi trong hệ sinh thái mô phỏng quản lý CLB esports.'],
    ['Berlaku Efektif: 1 Desember 2026 • Pengelola: Solok Studio • Domain Resmi: https://esportbos.com', 'Effective Date: December 1, 2026 • Operator: Solok Studio • Official Domain: https://esportbos.com', 'Berkuat Kuasa: 1 Disember 2026 • Pengendali: Solok Studio • Domain Rasmi: https://esportbos.com', 'प्रभावी तिथि: 1 दिसंबर 2026 • संचालक: Solok Studio • आधिकारिक डोमेन: https://esportbos.com', 'Epektibo: Disyembre 1, 2026 • Tagapamahala: Solok Studio • Opisyal na Domain: https://esportbos.com', 'Có hiệu lực từ: 1/12/2026 • Đơn vị quản lý: Solok Studio • Tên miền chính thức: https://esportbos.com'],
    ['Berlaku Efektif: 1 Desember 2026 • Pengelola: Solok Studio • Zona Waktu Resmi: Europe/London', 'Effective Date: December 1, 2026 • Operator: Solok Studio • Official Time Zone: Europe/London', 'Berkuat Kuasa: 1 Disember 2026 • Pengendali: Solok Studio • Zon Waktu Rasmi: Europe/London', 'प्रभावी तिथि: 1 दिसंबर 2026 • संचालक: Solok Studio • आधिकारिक समय क्षेत्र: Europe/London', 'Epektibo: Disyembre 1, 2026 • Tagapamahala: Solok Studio • Opisyal na Time Zone: Europe/London', 'Có hiệu lực từ: 1/12/2026 • Đơn vị quản lý: Solok Studio • Múi giờ chính thức: Europe/London'],
    ['01. Ruang Lingkup & Persetujuan', '01. Scope & Consent', '01. Skop & Persetujuan', '01. दायरा और सहमति', '01. Saklaw at Pahintulot', '01. Phạm vi & Chấp thuận'],
    ['02. Data yang Kami Kumpulkan', '02. Data We Collect', '02. Data yang Kami Kumpul', '02. हम जो डेटा एकत्र करते हैं', '02. Datos na Kinokolekta Namin', '02. Dữ liệu Chúng tôi Thu thập'],
    ['03. Tujuan Penggunaan Data', '03. Purpose of Data Use', '03. Tujuan Penggunaan Data', '03. डेटा उपयोग का उद्देश्य', '03. Layunin ng Paggamit ng Datos', '03. Mục đích Sử dụng Dữ liệu'],
    ['04. Cookies & Penyimpanan Lokal', '04. Cookies & Local Storage', '04. Kuki & Storan Tempatan', '04. कुकीज़ और स्थानीय संग्रहण', '04. Mga Cookie at Local Storage', '04. Cookie & Bộ nhớ Cục bộ'],
    ['05. Layanan Pihak Ketiga & Iklan', '05. Third-Party Services & Ads', '05. Perkhidmatan Pihak Ketiga & Iklan', '05. तृतीय-पक्ष सेवाएं और विज्ञापन', '05. Mga Serbisyong Third-Party at Ad', '05. Dịch vụ Bên thứ ba & Quảng cáo'],
    ['05. Layanan Pihak Ketiga & Jaringan Iklan', '05. Third-Party Services & Ad Networks', '05. Perkhidmatan Pihak Ketiga & Rangkaian Iklan', '05. तृतीय-पक्ष सेवाएं और विज्ञापन नेटवर्क', '05. Mga Serbisyong Third-Party at Ad Network', '05. Dịch vụ Bên thứ ba & Mạng Quảng cáo'],
    ['06. Keamanan & Retensi Data', '06. Security & Data Retention', '06. Keselamatan & Pengekalan Data', '06. सुरक्षा और डेटा प्रतिधारण', '06. Seguridad at Pagpapanatili ng Datos', '06. Bảo mật & Lưu trữ Dữ liệu'],
    ['07. Hak Pengguna & Privasi Anak', "07. User Rights & Children's Privacy", '07. Hak Pengguna & Privasi Kanak-kanak', '07. उपयोगकर्ता अधिकार और बाल गोपनीयता', '07. Karapatan ng User at Privacy ng Bata', '07. Quyền Người dùng & Quyền riêng tư Trẻ em'],
    ['08. Hubungi Kami', '08. Contact Us', '08. Hubungi Kami', '08. हमसे संपर्क करें', '08. Makipag-ugnayan sa Amin', '08. Liên hệ'],
    ['Apabila Anda tidak menyetujui bagian mana pun dari kebijakan ini, Anda dapat berhenti menggunakan platform dan mengajukan permintaan penutupan akun melalui kontak resmi kami.', 'If you do not agree with any part of this policy, you may stop using the platform and request account closure via our official contact.', 'Jika anda tidak bersetuju dengan mana-mana bahagian dasar ini, anda boleh berhenti menggunakan platform dan memohon penutupan akaun melalui kenalan rasmi kami.', 'यदि आप इस नीति के किसी भी हिस्से से सहमत नहीं हैं, तो आप प्लेटफ़ॉर्म का उपयोग बंद कर सकते हैं और हमारे आधिकारिक संपर्क के माध्यम से खाता बंद करने का अनुरोध कर सकते हैं।', 'Kung hindi ka sumasang-ayon sa anumang bahagi ng patakarang ito, maaari kang huminto sa paggamit ng platform at humiling ng pagsasara ng account.', 'Nếu bạn không đồng ý với bất kỳ phần nào của chính sách này, bạn có thể ngừng sử dụng nền tảng và yêu cầu đóng tài khoản qua kênh liên hệ chính thức.'],
    ['Untuk menjalankan permainan manajemen klub esports, menjaga keadilan kompetisi, serta memproses transaksi ekonomi virtual secara aman, kami mengumpulkan beberapa kategori data berikut:', 'To operate the esports club management game, maintain fair competition, and securely process virtual economy transactions, we collect the following categories of data:', 'Untuk mengendalikan permainan pengurusan kelab esports, menjaga keadilan pertandingan, serta memproses transaksi ekonomi maya dengan selamat, kami mengumpul kategori data berikut:', 'ईस्पोर्ट्स क्लब प्रबंधन गेम चलाने, निष्पक्ष प्रतिस्पर्धा बनाए रखने और वर्चुअल अर्थव्यवस्था लेनदेन को सुरक्षित रूप से संसाधित करने के लिए हम निम्न श्रेणियों का डेटा एकत्र करते हैं:', 'Upang patakbuhin ang esports club management game at ligtas na iproseso ang mga transaksyon, kinokolekta namin ang sumusunod na mga kategorya ng datos:', 'Để vận hành trò chơi quản lý CLB esports, duy trì công bằng và xử lý giao dịch kinh tế ảo an toàn, chúng tôi thu thập các nhóm dữ liệu sau:'],
    ['Seluruh informasi yang dikumpulkan hanya digunakan untuk kepentingan operasional yang sah, antara lain:', 'All collected information is used strictly for legitimate operational purposes, including:', 'Semua maklumat yang dikumpul hanya digunakan untuk tujuan operasi yang sah, antaranya:', 'एकत्र की गई सभी जानकारी का उपयोग केवल वैध परिचालन उद्देश्यों के लिए किया जाता है, जिनमें शामिल हैं:', 'Ang lahat ng nakolektang impormasyon ay ginagamit lamang para sa lehitimong operasyon, kabilang ang:', 'Mọi thông tin thu thập chỉ được dùng cho mục đích vận hành hợp pháp, bao gồm:'],
    ['Membuat, mengautentikasi, dan memelihara sesi akun serta progres klub esports Anda secara konsisten.', 'Creating, authenticating, and maintaining your account sessions and esports club progress consistently.', 'Mencipta, mengesahkan, dan mengekalkan sesi akaun serta kemajuan kelab esports anda secara konsisten.', 'आपके खाता सत्र और ईस्पोर्ट्स क्लब प्रगति को लगातार बनाना, प्रमाणित करना और बनाए रखना।', 'Paglikha, pagpapatunay, at pagpapanatili ng iyong mga account session at progreso ng esports club.', 'Tạo, xác thực và duy trì phiên tài khoản cũng như tiến trình CLB esports của bạn ổn định.'],
    ['Menghitung simulasi pertandingan, pembaruan energi per jam, jadwal makan, hasil latihan, pasar transfer, serta pembagian komisi referral secara akurat di sisi server.', 'Calculating match simulations, hourly energy updates, meal schedules, training results, transfer market activity, and referral commission payouts accurately server-side.', 'Mengira simulasi perlawanan, kemas kini tenaga setiap jam, jadual makan, keputusan latihan, pasaran pemindahan, serta pembahagian komisen rujukan secara tepat di sisi pelayan.', 'सर्वर-साइड पर मैच सिमुलेशन, प्रति घंटा ऊर्जा अपडेट, भोजन समय, प्रशिक्षण परिणाम, ट्रांसफर मार्केट और रेफ़रल कमीशन की सटीक गणना करना।', 'Pagkalkula ng mga laban, oras-oras na enerhiya, iskedyul ng pagkain, pagsasanay, transfer market, at komisyon sa referral sa server.', 'Tính toán mô phỏng trận đấu, năng lượng hằng giờ, lịch ăn, kết quả tập, chuyển nhượng và hoa hồng giới thiệu chính xác trên máy chủ.'],
    ['Memproses verifikasi KYC, antrean penarikan (withdraw), dan konfirmasi top-up secara manual oleh tim admin resmi.', 'Processing KYC verification, withdrawal queues, and manual top-up confirmations by the official admin team.', 'Memproses pengesahan KYC, giliran pengeluaran (withdraw), dan pengesahan tambah nilai manual oleh pasukan pentadbir rasmi.', 'आधिकारिक एडमिन टीम द्वारा KYC सत्यापन, निकासी कतार और मैन्युअल टॉप-अप पुष्टि को संसाधित करना।', 'Pagpoproseso ng KYC verification, pila sa pag-withdraw, at manual na kumpirmasyon ng top-up ng opisyal na admin team.', 'Xử lý xác minh KYC, hàng đợi rút tiền và xác nhận nạp tiền thủ công bởi đội ngũ quản trị viên.'],
    ['Anda dapat mengatur atau menonaktifkan cookies kapan saja melalui pengaturan peramban web Anda. Namun, menonaktifkan penyimpanan lokal atau cookies tertentu dapat memengaruhi fungsi login, sinkronisasi jam server, serta kelancaran beberapa halaman dashboard.', 'You can manage or disable cookies anytime in your web browser settings. However, disabling local storage or certain cookies may affect login, server time synchronization, and smooth operation of several dashboard pages.', 'Anda boleh mengurus atau melumpuhkan kuki pada bila-bila masa melalui tetapan pelayar web anda. Namun, melumpuhkan storan tempatan atau kuki tertentu boleh menjejaskan fungsi log masuk, penyegerakan masa pelayan, dan kelancaran beberapa halaman.', 'आप अपनी ब्राउज़र सेटिंग्स से कभी भी कुकीज़ अक्षम कर सकते हैं। हालांकि, ऐसा करने से लॉगिन, सर्वर समय सिंक और डैशबोर्ड पेजों का संचालन प्रभावित हो सकता है।', 'Maaari mong i-disable ang mga cookie sa setting ng browser anumang oras, ngunit maaari nitong maapektuhan ang pag-login at pag-sync ng oras ng server.', 'Bạn có thể tắt cookie bất cứ lúc nào trong cài đặt trình duyệt. Tuy nhiên, việc này có thể ảnh hưởng đến đăng nhập, đồng bộ giờ máy chủ và một số trang quản lý.'],
    ['EsportBos bekerja sama dengan penyedia infrastruktur tepercaya dan jaringan periklanan untuk menjalankan fitur platform:', 'EsportBos partners with trusted infrastructure providers and advertising networks to run platform features:', 'EsportBos bekerjasama dengan penyedia infrastruktur dipercayai dan rangkaian pengiklanan untuk menjalankan ciri platform:', 'EsportBos प्लेटफ़ॉर्म सुविधाएं चलाने के लिए विश्वसनीय अवसंरचना प्रदाताओं और विज्ञापन नेटवर्क के साथ साझेदारी करता है:', 'Nakikipagtulungan ang EsportBos sa mga pinagkakatiwalaang infrastructure provider at ad network upang patakbuhin ang platform:', 'EsportBos hợp tác với các nhà cung cấp hạ tầng uy tín và mạng quảng cáo để vận hành nền tảng:'],
    ['Mitra Pihak Ketiga', 'Third-Party Partner', 'Rakan Pihak Ketiga', 'तृतीय-पक्ष भागीदार', 'Third-Party Partner', 'Đối tác Bên thứ ba'],
    ['Fungsi di EsportBos', 'Role on EsportBos', 'Fungsi di EsportBos', 'EsportBos में भूमिका', 'Tungkulin sa EsportBos', 'Vai trò tại EsportBos'],
    ['Cakupan Data', 'Data Scope', 'Skop Data', 'डेटा दायरा', 'Saklaw ng Datos', 'Phạm vi Dữ liệu'],
    ['Autentikasi pengguna, manajemen sesi, serta sinkronisasi data klub & profil tim.', 'User authentication, session management, and club data & team profile sync.', 'Pengesahan pengguna, pengurusan sesi, serta penyegerakan data kelab & profil pasukan.', 'उपयोगकर्ता प्रमाणीकरण, सत्र प्रबंधन, और क्लब डेटा व टीम प्रोफ़ाइल सिंक।', 'Pagpapatunay ng user, pamamahala ng session, at pag-sync ng datos ng club at koponan.', 'Xác thực người dùng, quản lý phiên và đồng bộ dữ liệu CLB & hồ sơ đội.'],
    ['Email, UID, status verifikasi, dan metadata klub.', 'Email, UID, verification status, and club metadata.', 'E-mel, UID, status pengesahan, dan metadata kelab.', 'ईमेल, UID, सत्यापन स्थिति और क्लब मेटाडेटा।', 'Email, UID, katayuan ng pagberipika, at metadata ng club.', 'Email, UID, trạng thái xác minh và siêu dữ liệu CLB.'],
    ['UID, histori transaksi, status energi, dan log anti-abuse.', 'UID, transaction history, energy state, and anti-abuse logs.', 'UID, sejarah transaksi, status tenaga, dan log anti-penyalahgunaan.', 'UID, लेनदेन इतिहास, ऊर्जा स्थिति और एंटी-एब्यूज़ लॉग।', 'UID, kasaysayan ng transaksyon, estado ng enerhiya, at anti-abuse logs.', 'UID, lịch sử giao dịch, trạng thái năng lượng và nhật ký chống gian lận.'],
    ['Verifikasi keamanan anti-bot saat pendaftaran maupun aktivitas sensitif.', 'Anti-bot security verification during registration and sensitive actions.', 'Pengesahan keselamatan anti-bot semasa pendaftaran serta aktiviti sensitif.', 'पंजीकरण और संवेदनशील गतिविधियों के दौरान एंटी-बॉट सुरक्षा सत्यापन।', 'Pagberipika ng seguridad laban sa bot sa pagpaparehistro at mahahalagang aksyon.', 'Xác minh bảo mật chống bot khi đăng ký và thao tác nhạy cảm.'],
    ['Token tantangan dan sinyal integritas peramban.', 'Challenge tokens and browser integrity signals.', 'Token cabaran dan isyarat integriti pelayar.', 'चैलेंज टोकन और ब्राउज़र अखंडता संकेत।', 'Challenge token at mga signal ng integridad ng browser.', 'Mã xác thực và tín hiệu toàn vẹn trình duyệt.'],
    ['Penayangan iklan terprogram guna mendukung ekosistem game dan reward.', 'Programmatic ad serving to support the game ecosystem and rewards.', 'Paparan iklan terprogram untuk menyokong ekosistem permainan dan ganjaran.', 'गेम इकोसिस्टम और पुरस्कारों का समर्थन करने के लिए प्रोग्रामेटिक विज्ञापन।', 'Programmatic na pagpapakita ng ad upang suportahan ang laro at mga premyo.', 'Phân phối quảng cáo tự động nhằm duy trì hệ sinh thái game và phần thưởng.'],
    ['Cookie iklan (termasuk cookie DoubleClick/DART) & sinyal interaksi halaman.', 'Ad cookies (including DoubleClick/DART cookies) & page interaction signals.', 'Kuki iklan (termasuk kuki DoubleClick/DART) & isyarat interaksi halaman.', 'विज्ञापन कुकीज़ (DoubleClick/DART कुकीज़ सहित) और पेज इंटरैक्शन संकेत।', 'Mga ad cookie (kabilang ang DoubleClick/DART cookies) at signal ng interaksyon.', 'Cookie quảng cáo (bao gồm DoubleClick/DART) & tín hiệu tương tác trang.'],
    ['Cookie sesi iklan, alamat IP anonim, dan metrik tayangan.', 'Ad session cookies, anonymized IP address, and impression metrics.', 'Kuki sesi iklan, alamat IP tanpa nama, dan metrik tera.', 'विज्ञापन सत्र कुकीज़, अनाम IP पता और इंप्रेशन मेट्रिक्स।', 'Mga ad session cookie, anonymized IP address, at sukatan ng impression.', 'Cookie phiên quảng cáo, địa chỉ IP ẩn danh và chỉ số lượt hiển thị.'],
    ['Pengungkapan Khusus Google AdSense & Cookie Iklan', 'Google AdSense & Ad Cookie Disclosure', 'Pendedahan Khusus Google AdSense & Kuki Iklan', 'Google AdSense और विज्ञापन कुकी प्रकटीकरण', 'Pahayag sa Google AdSense at Ad Cookie', 'Công bố Riêng về Google AdSense & Cookie Quảng cáo'],
    ['Vendor pihak ketiga, termasuk Google, menggunakan cookies untuk menayangkan iklan berdasarkan kunjungan Anda sebelumnya ke situs web kami atau situs web lain di internet. Penggunaan cookie periklanan oleh Google memungkinkan Google dan mitranya menayangkan iklan kepada Anda berdasarkan kunjungan Anda ke EsportBos dan/atau situs lain.', 'Third-party vendors, including Google, use cookies to serve ads based on your prior visits to our website or other websites on the internet. Google’s use of advertising cookies enables it and its partners to serve ads to you based on your visit to EsportBos and/or other sites.', 'Vendor pihak ketiga, termasuk Google, menggunakan kuki untuk memaparkan iklan berdasarkan lawatan terdahulu anda ke laman web kami atau laman lain. Penggunaan kuki pengiklanan oleh Google membolehkan Google dan rakannya memaparkan iklan berdasarkan lawatan anda ke EsportBos dan/atau laman lain.', 'Google सहित तृतीय-पक्ष विक्रेता आपकी पिछली विज़िट के आधार पर विज्ञापन दिखाने के लिए कुकीज़ का उपयोग करते हैं। Google द्वारा विज्ञापन कुकीज़ के उपयोग से Google और उसके साझेदार EsportBos और/या अन्य साइटों की आपकी विज़िट के आधार पर विज्ञापन दिखा सकते हैं।', 'Gumagamit ang mga third-party vendor kabilang ang Google ng mga cookie upang magpakita ng mga ad batay sa iyong mga naunang pagbisita sa EsportBos o iba pang mga site sa internet.', 'Các nhà cung cấp bên thứ ba, bao gồm Google, sử dụng cookie để hiển thị quảng cáo dựa trên lượt truy cập trước đó của bạn vào EsportBos hoặc các trang web khác.'],
    ['Data akun dan catatan transaksi disimpan selama akun masih aktif atau sepanjang diperlukan untuk mematuhi kewajiban verifikasi, penyelesaian sengketa, dan pencegahan penipuan.', 'Account data and transaction records are retained while the account remains active or as long as necessary for verification, dispute resolution, and fraud prevention.', 'Data akaun dan rekod transaksi disimpan selagi akaun masih aktif atau sepanjang yang diperlukan untuk pengesahan, penyelesaian pertikaian, dan pencegahan penipuan.', 'खाता डेटा और लेनदेन रिकॉर्ड तब तक रखे जाते हैं जब तक खाता सक्रिय है या सत्यापन, विवाद समाधान और धोखाधड़ी की रोकथाम के लिए आवश्यक है।', 'Ang datos ng account at mga tala ng transaksyon ay iniimbak habang aktibo ang account o hanggang kinakailangan para sa pagberipika at pag-iwas sa panloloko.', 'Dữ liệu tài khoản và lịch sử giao dịch được lưu giữ khi tài khoản còn hoạt động hoặc trong thời gian cần thiết để xác minh, giải quyết tranh chấp và chống gian lận.'],
    ['Anda berhak meminta informasi mengenai data pribadi yang tersimpan pada akun Anda, memperbarui data profil tertentu, atau mengajukan penghapusan akun. Permintaan penghapusan akun dapat memengaruhi sisa aset virtual yang belum memenuhi syarat penarikan.', 'You have the right to request information about personal data stored on your account, update certain profile details, or request account deletion. Account deletion requests may affect remaining virtual assets that have not met withdrawal requirements.', 'Anda berhak meminta maklumat mengenai data peribadi yang disimpan pada akaun anda, mengemas kini butiran profil tertentu, atau memohon pemadaman akaun. Permohonan pemadaman akaun boleh menjejaskan baki aset maya yang belum memenuhi syarat pengeluaran.', 'आपको अपने खाते में संग्रहीत व्यक्तिगत डेटा के बारे में जानकारी मांगने, प्रोफ़ाइल अपडेट करने या खाता हटाने का अनुरोध करने का अधिकार है। खाता हटाने के अनुरोध शेष वर्चुअल संपत्तियों को प्रभावित कर सकते हैं।', 'May karapatan kang humiling ng impormasyon tungkol sa iyong datos, baguhin ang ilang detalye ng profile, o ipabura ang iyong account.', 'Bạn có quyền yêu cầu thông tin dữ liệu cá nhân lưu trên tài khoản, cập nhật hồ sơ hoặc yêu cầu xóa tài khoản. Việc xóa tài khoản có thể ảnh hưởng tới tài sản ảo chưa đủ điều kiện rút.'],
    ['Layanan EsportBos tidak ditujukan bagi anak-anak di bawah usia 13 tahun (atau batas usia minimum yang berlaku di yurisdiksi setempat). Kami tidak secara sadar mengumpulkan informasi pribadi dari anak di bawah batas usia tersebut. Jika Anda mengetahui adanya akun yang dibuat oleh pengguna di bawah umur tanpa izin orang tua/wali, segera hubungi kami untuk peninjauan dan penghapusan data.', 'EsportBos services are not directed to children under 13 years of age (or the minimum age applicable in your local jurisdiction). We do not knowingly collect personal information from children under that age. If you become aware of an account created by a minor without parental/guardian consent, please contact us immediately for review and deletion.', 'Perkhidmatan EsportBos tidak ditujukan kepada kanak-kanak di bawah umur 13 tahun (atau had umur minimum setempat). Kami tidak mengumpul maklumat peribadi kanak-kanak di bawah umur tersebut secara sengaja. Jika anda mengetahui kewujudan akaun bawah umur tanpa izin ibu bapa/penjaga, sila hubungi kami segera.', 'EsportBos सेवाएं 13 वर्ष से कम आयु के बच्चों के लिए नहीं हैं। हम जानबूझकर इस आयु से कम बच्चों की व्यक्तिगत जानकारी एकत्र नहीं करते हैं। यदि आपको किसी नाबालिग के खाते की जानकारी मिले, तो तुरंत हमसे संपर्क करें।', 'Hindi nakalaan ang EsportBos para sa mga batang wala pang 13 taong gulang. Kung may alam kang account ng menor de edad na walang pahintulot ng magulang, makipag-ugnayan agad sa amin.', 'Dịch vụ EsportBos không dành cho trẻ em dưới 13 tuổi. Chúng tôi không cố ý thu thập thông tin cá nhân từ trẻ dưới độ tuổi này. Nếu phát hiện tài khoản trẻ vị thành niên chưa có sự đồng ý của phụ huynh, vui lòng liên hệ ngay để xử lý.'],
    ['Kami dapat memperbarui Kebijakan Privasi ini sewaktu-waktu seiring perkembangan fitur game atau penyesuaian regulasi. Tanggal pembaruan terbaru akan selalu dicantumkan di bagian atas halaman ini.', 'We may update this Privacy Policy from time to time as game features evolve or regulations change. The latest update date is always displayed at the top of this page.', 'Kami boleh mengemas kini Dasar Privasi ini dari semasa ke semasa mengikut perkembangan ciri permainan atau peraturan. Tarikh kemas kini terkini sentiasa dipaparkan di bahagian atas halaman ini.', 'हम गेम सुविधाओं या नियमों के अनुसार समय-समय पर इस गोपनीयता नीति को अपडेट कर सकते हैं। नवीनतम अपडेट तिथि हमेशा इस पृष्ठ के शीर्ष पर दिखाई जाती है।', 'Maaari naming i-update ang Patakaran sa Privacy na ito anumang oras. Palaging makikita ang pinakabagong petsa ng pag-update sa itaas ng pahinang ito.', 'Chúng tôi có thể cập nhật Chính sách Bảo mật này theo thời gian cùng sự phát triển tính năng hoặc thay đổi pháp lý. Ngày cập nhật mới nhất luôn hiển thị ở đầu trang.'],
    ['Jika Anda memiliki pertanyaan mengenai privasi data, verifikasi akun, atau penggunaan cookies di EsportBos, silakan hubungi pengembang kami:', 'If you have questions regarding data privacy, account verification, or cookie usage on EsportBos, please contact our developer:', 'Jika anda mempunyai soalan mengenai privasi data, pengesahan akaun, atau penggunaan kuki di EsportBos, sila hubungi pembangun kami:', 'यदि आपके पास डेटा गोपनीयता, खाता सत्यापन या कुकी उपयोग के संबंध में प्रश्न हैं, तो कृपया हमारे डेवलपर से संपर्क करें:', 'Kung may tanong ka tungkol sa privacy ng datos, pagberipika ng account, o mga cookie sa EsportBos, makipag-ugnayan sa aming developer:', 'Nếu bạn có thắc mắc về quyền riêng tư dữ liệu, xác minh tài khoản hoặc cookie tại EsportBos, vui lòng liên hệ nhà phát triển:'],
    ['Studio Pengembang:', 'Developer Studio:', 'Studio Pembangun:', 'डेवलपर स्टूडियो:', 'Developer Studio:', 'Studio Phát triển:'],
    ['Email Resmi:', 'Official Email:', 'E-mel Rasmi:', 'आधिकारिक ईमेल:', 'Opisyal na Email:', 'Email Chính thức:'],
    ['Situs Web:', 'Website:', 'Laman Web:', 'वेबसाइट:', 'Website:', 'Trang web:'],

    // terms-of-service.html sections & table
    ['Aturan resmi ini mengatur hak, kewajiban, mekanisme ekonomi virtual, larangan kecurangan, ketentuan penarikan saldo (withdraw), sistem referral, serta distribusi hadiah event di EsportBos.', 'These official rules govern user rights, obligations, virtual economy mechanics, anti-cheat prohibitions, withdrawal terms, the referral system, and event prize distribution on EsportBos.', 'Peraturan rasmi ini mengawal hak, kewajipan, mekanisme ekonomi maya, larangan penipuan, syarat pengeluaran, sistem rujukan, serta pengagihan hadiah acara di EsportBos.', 'ये आधिकारिक नियम EsportBos पर अधिकारों, दायित्वों, वर्चुअल अर्थव्यवस्था, धोखाधड़ी निषेध, निकासी शर्तों, रेफ़रल प्रणाली और इवेंट पुरस्कार वितरण को नियंत्रित करते हैं।', 'Ang opisyal na mga tuntuning ito ang namamahala sa mga karapatan, obligasyon, ekonomiya, pagbabawal sa pandaraya, withdraw, referral, at pamamahagi ng premyo sa EsportBos.', 'Các quy tắc chính thức này điều chỉnh quyền lợi, nghĩa vụ, cơ chế kinh tế ảo, quy định chống gian lận, điều kiện rút tiền, hệ thống giới thiệu và trao giải sự kiện trên EsportBos.'],
    ['01. Penerimaan Ketentuan', '01. Acceptance of Terms', '01. Penerimaan Syarat', '01. शर्तों की स्वीकृति', '01. Pagtanggap sa mga Tuntunin', '01. Chấp nhận Điều khoản'],
    ['02. Aturan Main & Jadwal Harian', '02. Game Rules & Daily Schedule', '02. Peraturan & Jadual Harian', '02. खेल नियम और दैनिक समय-सारणी', '02. Mga Panuntunan at Araw-araw na Iskedyul', '02. Quy tắc Chơi & Lịch Hằng ngày'],
    ['02. Aturan Main & Siklus Harian (Daily Loop)', '02. Game Rules & Daily Loop', '02. Peraturan & Kitaran Harian (Daily Loop)', '02. खेल नियम और दैनिक चक्र (डेली लूप)', '02. Mga Panuntunan at Araw-araw na Siklo', '02. Quy tắc Chơi & Chu kỳ Hằng ngày'],
    ['03. Larangan Bot & Multi-Akun', '03. No Bots & Multi-Account Ban', '03. Larangan Bot & Pelbagai Akaun', '03. बॉट्स और मल्टी-अकाउंट निषेध', '03. Pagbabawal sa Bot at Maraming Account', '03. Cấm Bot & Đa Tài khoản'],
    ['03. Larangan Kecurangan, Bot, & Multi-Akun', '03. Prohibition of Cheating, Bots & Multi-Accounts', '03. Larangan Penipuan, Bot & Pelbagai Akaun', '03. धोखाधड़ी, बॉट्स और मल्टी-अकाउंट निषेध', '03. Pagbabawal sa Pandaraya, Bot at Maraming Account', '03. Cấm Gian lận, Bot & Nhiều Tài khoản'],
    ['04. Ekonomi Virtual & Withdraw', '04. Virtual Economy & Withdrawals', '04. Ekonomi Maya & Pengeluaran', '04. वर्चुअल अर्थव्यवस्था और निकासी', '04. Virtual Economy at Pag-withdraw', '04. Kinh tế Ảo & Rút tiền'],
    ['04. Ekonomi Virtual, Top-Up, & Sistem Withdraw', '04. Virtual Economy, Top-Up & Withdraw System', '04. Ekonomi Maya, Tambah Nilai & Sistem Pengeluaran', '04. वर्चुअल अर्थव्यवस्था, टॉप-अप और निकासी प्रणाली', '04. Virtual Economy, Top-Up at Sistema ng Withdraw', '04. Kinh tế Ảo, Nạp tiền & Hệ thống Rút tiền'],
    ['05. Referral & Lelang Referral', '05. Referrals & Referral Auctions', '05. Rujukan & Lelongan Rujukan', '05. रेफ़रल और रेफ़रल नीलामी', '05. Referral at Subasta ng Referral', '05. Giới thiệu & Đấu giá Giới thiệu'],
    ['05. Sistem Referral & Lelang Referral', '05. Referral System & Referral Auctions', '05. Sistem Rujukan & Lelongan Rujukan', '05. रेफ़रल प्रणाली और रेफ़रल नीलामी', '05. Sistema ng Referral at Subasta ng Referral', '05. Hệ thống Giới thiệu & Đấu giá Giới thiệu'],
    ['06. Pembagian Hadiah Event', '06. Event Prize Distribution', '06. Pengagihan Hadiah Acara', '06. इवेंट पुरस्कार वितरण', '06. Pamamahagi ng Premyo sa Event', '06. Phân phối Giải thưởng Sự kiện'],
    ['06. Pembagian Hadiah Event & Turnamen', '06. Event & Tournament Prize Distribution', '06. Pengagihan Hadiah Acara & Kejohanan', '06. इवेंट और टूर्नामेंट पुरस्कार वितरण', '06. Pamamahagi ng Premyo sa Event at Tournament', '06. Phân phối Giải thưởng Sự kiện & Giải đấu'],
    ['07. Tayangan Iklan & Gerbang Akses', '07. Ads & Activity Gates', '07. Paparan Iklan & Gerbang Akses', '07. विज्ञापन और गतिविधि गेट', '07. Mga Ad at Activity Gate', '07. Hiển thị Quảng cáo & Cổng Hoạt động'],
    ['07. Tayangan Iklan & Gerbang Aktivitas', '07. Ad Impressions & Activity Gates', '07. Tayangan Iklan & Gerbang Aktiviti', '07. विज्ञापन प्रदर्शन और गतिविधि गेट', '07. Mga Ad at Activity Gate', '07. Quảng cáo & Cổng Hoạt động'],
    ['08. Pembatasan Tanggung Jawab', '08. Limitation of Liability', '08. Had Liabiliti', '08. दायित्व की सीमा', '08. Limitasyon ng Pananagutan', '08. Giới hạn Trách nhiệm'],
    ['08. Penyeimbangan Ekonomi & Pembatasan Tanggung Jawab', '08. Economy Rebalancing & Limitation of Liability', '08. Pengimbangan Ekonomi & Had Liabiliti', '08. अर्थव्यवस्था संतुलन और दायित्व की सीमा', '08. Pagbabalanse ng Ekonomiya at Limitasyon ng Pananagutan', '08. Cân bằng Kinh tế & Giới hạn Trách nhiệm'],
    ['Parameter Ekonomi & Withdraw', 'Economy & Withdraw Parameter', 'Parameter Ekonomi & Pengeluaran', 'अर्थव्यवस्था और निकासी पैरामीटर', 'Parameter ng Ekonomiya at Withdraw', 'Thông số Kinh tế & Rút tiền'],
    ['Ketentuan Berlaku', 'Applicable Terms', 'Syarat Terpakai', 'लागू शर्तें', 'Mga Nalalapat na Tuntunin', 'Quy định Áp dụng'],
    ['Rasio Referensi Konversi', 'Reference Conversion Ratio', 'Nisbah Rujukan Penukaran', 'संदर्भ रूपांतरण अनुपात', 'Batayang Palitan', 'Tỷ lệ Quy đổi Tham chiếu'],
    ['1 Diamond = 1.000 Gold = 1.000.000 Currency (berlaku biaya konversi satu arah sesuai konfigurasi server)', '1 Diamond = 1,000 Gold = 1,000,000 Currency (one-way conversion fees apply per server config)', '1 Diamond = 1,000 Gold = 1,000,000 Currency (cukai penukaran sehala dikenakan mengikut konfigurasi pelayan)', '1 डायमंड = 1,000 गोल्ड = 1,000,000 करेंसी (सर्वर कॉन्फ़िग के अनुसार एकतरफा रूपांतरण शुल्क लागू)', '1 Diamond = 1,000 Gold = 1,000,000 Currency (may bayad sa isang direksyong pagpapalit ayon sa server)', '1 Diamond = 1.000 Gold = 1.000.000 Currency (áp dụng thuế quy đổi một chiều theo cấu hình máy chủ)'],
    ['Minimal Penarikan (Withdraw)', 'Minimum Withdrawal', 'Pengeluaran Minimum (Withdraw)', 'न्यूनतम निकासी', 'Minimum na Pag-withdraw', 'Rút Tối thiểu'],
    ['25 Diamond per pengajuan', '25 Diamond per request', '25 Diamond setiap permohonan', 'प्रति अनुरोध 25 डायमंड', '25 Diamond bawat kahilingan', '25 Diamond mỗi lần yêu cầu'],
    ['Biaya Admin & Pemrosesan', 'Admin & Processing Fee', 'Yuran Pentadbir & Pemprosesan', 'एडमिन और प्रोसेसिंग शुल्क', 'Bayad sa Admin at Pagproseso', 'Phí Quản trị & Xử lý'],
    ['15% dari nominal Diamond yang ditarik (estimasi bersih 21,25 USDT pada penarikan minimum 25 Diamond)', '15% of withdrawn Diamond amount (estimated 21.25 USDT net on minimum 25 Diamond withdrawal)', '15% daripada jumlah Diamond dikeluarkan (anggaran bersih 21.25 USDT pada pengeluaran minimum 25 Diamond)', 'निकाले गए डायमंड का 15% (25 डायमंड की न्यूनतम निकासी पर लगभग 21.25 USDT शुद्ध)', '15% ng halaga ng na-withdraw na Diamond (tinatayang 21.25 USDT net sa minimum na 25 Diamond)', '15% số Diamond rút (ước tính thực nhận 21,25 USDT khi rút tối thiểu 25 Diamond)'],
    ['Syarat Usia Akun & Cooldown', 'Account Age & Cooldown Requirements', 'Syarat Umur Akaun & Tempoh Tunggu', 'खाता आयु और कूलडाउन शर्तें', 'Edad ng Account at Cooldown', 'Điều kiện Tuổi Tài khoản & Thời gian chờ'],
    ['Usia akun minimal 90 hari sejak registrasi, maksimal 1 antrean aktif, jeda antar penarikan 30 hari', 'Minimum 90 days account age since registration, max 1 active queue, 30-day cooldown between withdrawals', 'Umur akaun minimum 90 hari sejak pendaftaran, maksimum 1 giliran aktif, jarak 30 hari antara pengeluaran', 'पंजीकरण से न्यूनतम 90 दिन खाता आयु, अधिकतम 1 सक्रिय कतार, निकासी के बीच 30 दिन का अंतराल', 'Hindi bababa sa 90 araw ang edad ng account, max 1 aktibong pila, 30 araw na pagitan bawat withdraw', 'Tuổi tài khoản tối thiểu 90 ngày từ lúc đăng ký, tối đa 1 yêu cầu đang chờ, cách nhau 30 ngày giữa các lần rút'],
    ['Verifikasi Identitas (KYC)', 'Identity Verification (KYC)', 'Pengesahan Identiti (KYC)', 'पहचान सत्यापन (KYC)', 'Pagberipika ng Pagkakakilanlan (KYC)', 'Xác minh Danh tính (KYC)'],
    ['Wajib menyelesaikan verifikasi KYC (1 identitas sah per 1 akun withdraw) sebelum penarikan pertama', 'Must complete KYC verification (1 valid ID per withdrawal account) prior to first withdrawal', 'Wajib melengkapkan pengesahan KYC (1 identiti sah bagi setiap 1 akaun pengeluaran) sebelum pengeluaran pertama', 'पहली निकासी से पहले KYC सत्यापन पूरा करना अनिवार्य है (प्रति निकासी खाते 1 वैध पहचान पत्र)', 'Kinakailangang makumpleto ang KYC verification (1 wastong ID bawat withdraw account) bago ang unang withdraw', 'Bắt buộc hoàn thành xác minh KYC (1 giấy tờ hợp lệ cho 1 tài khoản rút) trước lần rút đầu tiên'],
    ['Mekanisme Pencairan', 'Payout Mechanism', 'Mekanisme Pembayaran', 'भुगतान तंत्र', 'Paraan ng Pagbabayad', 'Cơ chế Giải ngân'],
    ['Pemain dapat mengundang manajer baru menggunakan kode referral pribadi. Hubungan referral memiliki ketentuan masa bakti dan mekanisme pasar sebagai berikut:', 'Players may invite new managers using a personal referral code. Referral relationships follow these tenure rules and market mechanics:', 'Pemain boleh menjemput pengurus baharu menggunakan kod rujukan peribadi. Hubungan rujukan tertakluk kepada syarat tempoh dan mekanisme pasaran berikut:', 'खिलाड़ी व्यक्तिगत रेफ़रल कोड से नए मैनेजरों को आमंत्रित कर सकते हैं। रेफ़रल संबंधों में निम्न कार्यकाल और बाज़ार नियम लागू होते हैं:', 'Maaaring mag-imbita ng mga bagong manager gamit ang personal na referral code. Sumusunod ang referral sa mga sumusunod na panuntunan:', 'Người chơi có thể mời quản lý mới bằng mã giới thiệu cá nhân. Quan hệ giới thiệu tuân theo các quy định về thời hạn và cơ chế thị trường sau:'],
    ['Solok Studio dapat menyelenggarakan turnamen musiman, liga prediksi, maupun event komunitas secara berkala dengan hadiah berupa aset virtual (Currency, Gold, Diamond) maupun penghargaan khusus lainnya.', 'Solok Studio may periodically host seasonal tournaments, prediction leagues, or community events rewarding virtual assets (Currency, Gold, Diamond) and other special prizes.', 'Solok Studio boleh menganjurkan kejohanan bermusim, liga ramalan, atau acara komuniti secara berkala dengan ganjaran aset maya (Currency, Gold, Diamond) serta hadiah khas lain.', 'Solok Studio समय-समय पर मौसमी टूर्नामेंट, भविष्यवाणी लीग या सामुदायिक कार्यक्रम आयोजित कर सकता है जिनमें वर्चुअल संपत्ति (करेंसी, गोल्ड, डायमंड) और अन्य विशेष पुरस्कार दिए जाते हैं।', 'Maaaring magdaos ang Solok Studio ng mga pana-panahong tournament, prediction league, o community event na may premyong Currency, Gold, Diamond.', 'Solok Studio có thể định kỳ tổ chức các giải đấu theo mùa, giải dự đoán hoặc sự kiện cộng đồng với phần thưởng là tài sản ảo (Currency, Gold, Diamond) và giải đặc biệt.'],
    ['Kelayakan pemenang ditentukan sepenuhnya oleh papan skor resmi yang tercatat di server serta lolos pemeriksaan anti-kecurangan.', 'Winner eligibility is determined strictly by the official server-recorded scoreboard and successful anti-cheat screening.', 'Kelayakan pemenang ditentukan sepenuhnya oleh papan skor rasmi yang direkodkan di pelayan serta lulus semakan anti-penipuan.', 'विजेता की पात्रता पूरी तरह से सर्वर पर दर्ज आधिकारिक स्कोरबोर्ड और एंटी-चीट जांच उत्तीर्ण करने से निर्धारित होती है।', 'Ang pagiging karapat-dapat ng nanalo ay nakabatay sa opisyal na scoreboard sa server at pagpasa sa anti-cheat check.', 'Tư cách người thắng giải được xác định hoàn toàn bởi bảng điểm chính thức trên máy chủ và vượt qua kiểm tra chống gian lận.'],
    ['Hadiah event tidak dapat dialihkan ke akun lain di luar mekanisme pasar resmi di dalam game.', 'Event prizes cannot be transferred to other accounts outside official in-game market mechanics.', 'Hadiah acara tidak boleh dipindahkan ke akaun lain di luar mekanisme pasaran rasmi dalam permainan.', 'इवेंट पुरस्कारों को गेम के आधिकारिक मार्केट तंत्र के बाहर किसी अन्य खाते में स्थानांतरित नहीं किया जा सकता।', 'Hindi maaaring ilipat ang mga premyo sa event sa ibang account sa labas ng opisyal na merkado ng laro.', 'Phần thưởng sự kiện không thể chuyển cho tài khoản khác ngoài cơ chế thị trường chính thức trong game.'],
    ['Untuk menjaga agar EsportBos tetap dapat diakses secara gratis, platform menampilkan iklan dari mitra resmi termasuk Google AdSense dan Adsterra. Sebelum memulai pertandingan atau sesi latihan harian, sistem dapat menampilkan gerbang jeda iklan singkat (10 detik) sebagai bagian dari dukungan ekosistem permainan.', 'To keep EsportBos free to access, the platform displays advertisements from official partners including Google AdSense and Adsterra. Prior to starting a match or daily training session, the system may present a brief 10-second ad gate to support the game ecosystem.', 'Bagi memastikan EsportBos kekal percuma diakses, platform memaparkan iklan daripada rakan rasmi termasuk Google AdSense dan Adsterra. Sebelum memulakan perlawanan atau sesi latihan harian, sistem boleh memaparkan gerbang iklan ringkas (10 saat) bagi menyokong ekosistem permainan.', 'EsportBos को निःशुल्क रखने के लिए, प्लेटफ़ॉर्म Google AdSense और Adsterra सहित आधिकारिक भागीदारों के विज्ञापन दिखाता है। मैच या दैनिक प्रशिक्षण शुरू करने से पहले 10 सेकंड का संक्षिप्त विज्ञापन गेट दिखाया जा सकता है।', 'Upang manatiling libre ang EsportBos, nagpapakita ang platform ng mga ad mula sa Google AdSense at Adsterra. Bago magsimula ng laban o pagsasanay, maaaring lumabas ang maikling 10-segundong ad gate.', 'Để giữ EsportBos miễn phí, nền tảng hiển thị quảng cáo từ các đối tác chính thức gồm Google AdSense và Adsterra. Trước khi bắt đầu trận đấu hoặc buổi tập hằng ngày, hệ thống có thể hiển thị cổng chờ quảng cáo 10 giây.'],
    ['Solok Studio berhak melakukan penyesuaian parameter ekonomi, tarif pajak pasar, biaya perawatan mingguan, maupun jadwal pemeliharaan server demi menjaga stabilitas jangka panjang permainan. Perubahan penting akan diinformasikan melalui papan pembaruan di dalam platform.', 'Solok Studio reserves the right to adjust economy parameters, market tax rates, weekly upkeep fees, or server maintenance schedules to protect long-term game stability. Material changes are announced through the in-platform updates notice.', 'Solok Studio berhak melaraskan parameter ekonomi, kadar cukai pasaran, kos penyelenggaraan mingguan, atau jadual penyelenggaraan pelayan demi kestabilan jangka panjang permainan. Perubahan penting akan dimaklumkan melalui papan kemas kini platform.', 'गेम की दीर्घकालिक स्थिरता के लिए Solok Studio आर्थिक मापदंड, मार्केट टैक्स दरें, साप्ताहिक रखरखाव शुल्क या सर्वर रखरखाव समय-सारणी समायोजित करने का अधिकार सुरक्षित रखता है।', 'May karapatan ang Solok Studio na baguhin ang mga parameter ng ekonomiya, buwis sa merkado, at iskedyul ng server para sa pangmatagalang katatagan ng laro.', 'Solok Studio có quyền điều chỉnh các thông số kinh tế, thuế suất thị trường, phí bảo trì hằng tuần hoặc lịch bảo trì máy chủ để đảm bảo ổn định lâu dài. Thông tin quan trọng sẽ được thông báo trên bảng cập nhật.'],

    // Remaining HTML labels & dynamic JS alert/confirm/status messages
    ['Slot Sponsor Maksimal:', 'Max Sponsor Slots:', 'Slot Penaja Maksimum:', 'अधिकतम प्रायोजक स्लॉट:', 'Pinakamataas na Sponsor Slot:', 'Suất Tài trợ Tối đa:'],
    ['Bonus Popularitas:', 'Popularity Bonus:', 'Bonus Populariti:', 'लोकप्रियता बोनस:', 'Bonus sa Popularidad:', 'Thưởng Độ nổi tiếng:'],
    ['| ⚔️ Match Hari Ini:', "| ⚔️ Today's Match:", '| ⚔️ Perlawanan Hari Ini:', '| ⚔️ आज का मैच:', '| ⚔️ Laban Ngayon:', '| ⚔️ Trận Hôm nay:'],
    ['Mohon isi semua data dengan valid!', 'Please fill in all fields validly!', 'Sila isi semua data dengan sah!', 'कृपया सभी फ़ील्ड मान्य रूप से भरें!', 'Pakipunan nang wasto ang lahat ng patlang!', 'Vui lòng điền đầy đủ thông tin hợp lệ!'],
    ['Yakin ingin mereset semua isi market gratis milik Anda?', 'Are you sure you want to reset all market listings?', 'Adakah anda pasti mahu menetapkan semula semua senarai pasaran?', 'क्या आप वाकई सभी मार्केट लिस्टिंग रीसेट करना चाहते हैं?', 'Sigurado ka bang gusto mong i-reset ang lahat ng listahan sa merkado?', 'Bạn có chắc muốn đặt lại toàn bộ danh sách thị trường?'],
    ['Market berhasil direset!', 'Market reset successfully!', 'Pasaran berjaya ditetapkan semula!', 'मार्केट सफलतापूर्वक रीसेट हो गया!', 'Matagumpay na na-reset ang merkado!', 'Đã đặt lại thị trường thành công!'],
    ['Yakin ingin menghapus data pertandingan Anda?', 'Are you sure you want to delete your match data?', 'Adakah anda pasti mahu memadam data perlawanan anda?', 'क्या आप वाकई अपना मैच डेटा हटाना चाहते हैं?', 'Sigurado ka bang gusto mong burahin ang iyong datos ng laban?', 'Bạn có chắc muốn xóa dữ liệu trận đấu của bạn?'],
    ['Data pertandingan berhasil dihapus!', 'Match data deleted successfully!', 'Data perlawanan berjaya dipadam!', 'मैच डेटा सफलतापूर्वक हटा दिया गया!', 'Matagumpay na nabura ang datos ng laban!', 'Đã xóa dữ liệu trận đấu thành công!'],
    ['Data berhasil dibersihkan. Anda akan di-logout.', 'Data cleared successfully. You will be logged out.', 'Data berjaya dibersihkan. Anda akan dilog keluar.', 'डेटा सफलतापूर्वक साफ़ हो गया। आपको लॉग आउट किया जाएगा।', 'Matagumpay na nabura ang datos. Ila-logout ka.', 'Đã xóa dữ liệu thành công. Bạn sẽ được đăng xuất.'],
    ['Tindakan dibatalkan.', 'Action canceled.', 'Tindakan dibatalkan.', 'कार्रवाई रद्द कर दी गई।', 'Kinansela ang aksyon.', 'Đã hủy thao tác.'],
    ['Akses ditolak. Mengalihkan ke halaman login...', 'Access denied. Redirecting to login...', 'Akses ditolak. Mengalihkan ke halaman log masuk...', 'पहुंच अस्वीकृत। लॉगिन पर रीडायरेक्ट हो रहा है...', 'Tinanggihan ang access. Nagre-redirect sa login...', 'Truy cập bị từ chối. Đang chuyển hướng về trang đăng nhập...'],
    ['Ukuran file terlalu besar! Maksimal 2MB.', 'File size is too large! Maximum 2MB.', 'Saiz fail terlalu besar! Maksimum 2MB.', 'फ़ाइल का आकार बहुत बड़ा है! अधिकतम 2MB।', 'Masyadong malaki ang file! Maximum 2MB.', 'Dung lượng tệp quá lớn! Tối đa 2MB.'],
    ['File harus berupa gambar!', 'File must be an image!', 'Fail mestilah gambar!', 'फ़ाइल एक छवि होनी चाहिए!', 'Dapat na larawan ang file!', 'Tệp phải là hình ảnh!'],
    ['Mengupload foto...', 'Uploading photo...', 'Memuat naik foto...', 'फ़ोटो अपलोड हो रही है...', 'Ina-upload ang larawan...', 'Đang tải ảnh lên...'],
    ['Upload berhasil!', 'Upload successful!', 'Muat naik berjaya!', 'अपलोड सफल रहा!', 'Matagumpay ang pag-upload!', 'Tải lên thành công!'],
    ['Gagal upload. Pastikan Firebase Storage aktif.', 'Upload failed. Make sure Firebase Storage is active.', 'Muat naik gagal. Pastikan Firebase Storage aktif.', 'अपलोड विफल। सुनिश्चित करें कि Firebase Storage सक्रिय है।', 'Nabigo ang pag-upload. Tiyaking aktibo ang Firebase Storage.', 'Tải lên thất bại. Hãy đảm bảo Firebase Storage đang hoạt động.'],
    ['Yakin ingin menghapus foto profil?', 'Are you sure you want to delete your profile photo?', 'Adakah anda pasti mahu memadam foto profil?', 'क्या आप वाकई प्रोफ़ाइल फ़ोटो हटाना चाहते हैं?', 'Sigurado ka bang gusto mong burahin ang profile photo?', 'Bạn có chắc muốn xóa ảnh đại diện?'],
    ['Foto profil dihapus.', 'Profile photo deleted.', 'Foto profil dipadam.', 'प्रोफ़ाइल फ़ोटो हटाई गई।', 'Nabura ang profile photo.', 'Đã xóa ảnh đại diện.'],
    ['Gagal menghapus foto.', 'Failed to delete photo.', 'Gagal memadam foto.', 'फ़ोटो हटाने में विफल।', 'Nabigong burahin ang larawan.', 'Không thể xóa ảnh.'],
    ['Username dan Nama Klub wajib diisi!', 'Username and Club Name are required!', 'Nama Pengguna dan Nama Kelab wajib diisi!', 'यूज़रनेम और क्लब का नाम आवश्यक है!', 'Kinakailangan ang Username at Pangalan ng Club!', 'Vui lòng nhập Tên người dùng và Tên CLB!'],
    ['Profil berhasil diupdate! Silakan refresh halaman untuk memastikan sinkronisasi penuh.', 'Profile updated successfully! Please refresh the page to ensure full synchronization.', 'Profil berjaya dikemas kini! Sila muat semula halaman untuk penyegerakan penuh.', 'प्रोफ़ाइल सफलतापूर्वक अपडेट की गई! पूर्ण सिंक्रनाइज़ेशन के लिए कृपया पेज रीफ्रेश करें।', 'Matagumpay na na-update ang profile! Paki-refresh ang pahina.', 'Đã cập nhật hồ sơ thành công! Vui lòng tải lại trang để đồng bộ hoàn toàn.'],
    ['Password baru dan konfirmasi tidak cocok!', 'New password and confirmation do not match!', 'Kata laluan baharu dan pengesahan tidak sepadan!', 'नया पासवर्ड और पुष्टि मेल नहीं खाते!', 'Hindi tugma ang bagong password at kumpirmasyon!', 'Mật khẩu mới và xác nhận không khớp!'],
    ['Password berhasil diubah!', 'Password changed successfully!', 'Kata laluan berjaya ditukar!', 'पासवर्ड सफलतापूर्वक बदल दिया गया!', 'Matagumpay na napalitan ang password!', 'Đã đổi mật khẩu thành công!'],
    ['Fitur 2FA dikelola melalui Firebase Authentication Console (Multi-Factor Authentication).', '2FA is managed through the Firebase Authentication Console (Multi-Factor Authentication).', 'Ciri 2FA diuruskan melalui Konsol Pengesahan Firebase (Pengesahan Berbilang Faktor).', '2FA को Firebase Authentication Console (Multi-Factor Authentication) के माध्यम से प्रबंधित किया जाता है।', 'Ang 2FA ay pinamamahalaan sa Firebase Authentication Console (Multi-Factor Authentication).', 'Tính năng 2FA được quản lý qua Firebase Authentication Console (Xác thực đa yếu tố).'],
    ['Yakin ingin logout dari sesi ini?', 'Are you sure you want to log out of this session?', 'Adakah anda pasti mahu log keluar dari sesi ini?', 'क्या आप वाकई इस सत्र से लॉग आउट करना चाहते हैं?', 'Sigurado ka bang gusto mong mag-logout sa session na ito?', 'Bạn có chắc muốn đăng xuất khỏi phiên này?'],
    ['Belum ada catatan Ledger untuk diekspor.', 'No Ledger entries to export yet.', 'Belum ada rekod Lejar untuk dieksport.', 'निर्यात करने के लिए अभी कोई लेजर प्रविष्टि नहीं है।', 'Wala pang tala ng Ledger na mae-export.', 'Chưa có bản ghi Sổ cái nào để xuất.'],
    ['Slot sponsor penuh! Upgrade fasilitas kantor untuk menambah slot.', 'Sponsor slots are full! Upgrade office facilities to add more slots.', 'Slot penaja penuh! Naik taraf kemudahan pejabat untuk menambah slot.', 'स्पॉन्सर स्लॉट भर चुके हैं! अधिक स्लॉट के लिए कार्यालय सुविधाएं अपग्रेड करें।', 'Puno na ang sponsor slot! I-upgrade ang opisina upang magdagdag ng slot.', 'Đã đầy suất tài trợ! Hãy nâng cấp văn phòng để mở thêm suất.'],
    ['Yakin ingin membatalkan sponsor ini?', 'Are you sure you want to cancel this sponsor?', 'Adakah anda pasti mahu membatalkan penaja ini?', 'क्या आप वाकई इस प्रायोजक को रद्द करना चाहते हैं?', 'Sigurado ka bang gusto mong kanselahin ang sponsor na ito?', 'Bạn có chắc muốn hủy nhà tài trợ này?'],
    ['Sesi Latihan Harian Selesai (1/1) — Skill aman dari penalti harian hari ini.', 'Daily Training Session Completed (1/1) — Skill is safe from today\'s daily penalty.', 'Sesi Latihan Harian Selesai (1/1) — Kemahiran selamat daripada penalti harian hari ini.', 'दैनिक प्रशिक्षण सत्र पूर्ण (1/1) — आज कौशल दैनिक दंड से सुरक्षित है।', 'Tapos na ang Araw-araw na Pagsasanay (1/1) — Ligtas ang skill ngayon.', 'Đã hoàn thành Tập luyện Hằng ngày (1/1) — Kỹ năng an toàn không bị trừ hôm nay.'],
    ['Kuota Tersedia (0/1) — Latih 1 pemain (+1 Skill). Tidak latihan hari ini = -1 Skill besok!', 'Quota Available (0/1) — Train 1 player (+1 Skill). Skipping today = -1 Skill tomorrow!', 'Kuota Tersedia (0/1) — Latih 1 pemain (+1 Kemahiran). Tiada latihan hari ini = -1 Kemahiran esok!', 'कोटा उपलब्ध (0/1) — 1 खिलाड़ी को प्रशिक्षित करें (+1 कौशल)। आज न करने पर कल -1 कौशल!', 'May Quota pa (0/1) — Magsanay ng 1 manlalaro (+1 Skill). Walang praktis ngayon = -1 Skill bukas!', 'Còn lượt (0/1) — Tập 1 tuyển thủ (+1 Kỹ năng). Bỏ tập hôm nay = -1 Kỹ năng ngày mai!'],
    ['Top-Up sekarang diproses melalui verifikasi manual Admin (QRIS DANA Bisnis / USDT Solana). Mengalihkan ke halaman Pendanaan Klub...', 'Top-Ups are now processed via manual Admin verification (QRIS DANA Business / USDT Solana). Redirecting to Club Funding...', 'Tambah Nilai kini diproses melalui pengesahan manual Pentadbir (QRIS DANA Perniagaan / USDT Solana). Mengalihkan ke Pembiayaan Kelab...', 'टॉप-अप अब मैन्युअल एडमिन सत्यापन (QRIS DANA बिज़नेस / USDT सोलाना) द्वारा संसाधित किए जाते हैं। क्लब फंडिंग पर रीडायरेक्ट हो रहा है...', 'Pinoproseso na ngayon ang Top-Up sa manual na pagberipika ng Admin. Nagre-redirect sa Pagpopondo ng Club...', 'Nạp tiền hiện được xử lý qua Admin xác minh thủ công (QRIS DANA / USDT Solana). Đang chuyển hướng sang Nạp quỹ CLB...'],
    ['Silakan login dulu', 'Please log in first', 'Sila log masuk dahulu', 'कृपया पहले लॉगिन करें', 'Mag-login muna', 'Vui lòng đăng nhập trước'],
    ['Redirecting ke login...', 'Redirecting to login...', 'Mengalihkan ke log masuk...', 'लॉगिन पर रीडायरेक्ट हो रहा है...', 'Nagre-redirect sa login...', 'Đang chuyển hướng đăng nhập...'],
    ['Tidak ada transaksi pending', 'No pending transactions', 'Tiada transaksi tertunda', 'कोई लंबित लेनदेन नहीं', 'Walang nakabinbing transaksyon', 'Không có giao dịch đang chờ'],
    ['Coba lagi nanti', 'Try again later', 'Cuba lagi nanti', 'बाद में पुनः प्रयास करें', 'Subukan muli mamaya', 'Thử lại sau'],
    ['Pembayaran Berhasil!', 'Payment Successful!', 'Pembayaran Berjaya!', 'भुगतान सफल!', 'Matagumpay ang Pagbabayad!', 'Thanh toán Thành công!'],
    ['Saldo berhasil ditambahkan!', 'Balance added successfully!', 'Baki berjaya ditambah!', 'बैलेंस सफलतापूर्वक जोड़ा गया!', 'Matagumpay na naidagdag ang balanse!', 'Đã cộng số dư thành công!'],
    ['Verifikasi pembayaran...', 'Verifying payment...', 'Mengesahkan pembayaran...', 'भुगतान सत्यापित हो रहा है...', 'Bineberipika ang pagbabayad...', 'Đang xác minh thanh toán...'],
    ['Hubungi admin', 'Contact admin', 'Hubungi pentadbir', 'एडमिन से संपर्क करें', 'Makipag-ugnayan sa admin', 'Liên hệ quản trị viên'],
    ['Gagal memuat data. Silakan refresh halaman.', 'Failed to load data. Please refresh the page.', 'Gagal memuatkan data. Sila muat semula halaman.', 'डेटा लोड करने में विफल। कृपया पेज रीफ्रेश करें।', 'Nabigong i-load ang datos. Paki-refresh ang pahina.', 'Không thể tải dữ liệu. Vui lòng tải lại trang.'],
    ['Data tim belum dimuat. Silakan refresh halaman.', 'Team data not loaded yet. Please refresh the page.', 'Data pasukan belum dimuatkan. Sila muat semula halaman.', 'टीम डेटा अभी लोड नहीं हुआ है। कृपया पेज रीफ्रेश करें।', 'Hindi pa na-load ang datos ng koponan. Paki-refresh ang pahina.', 'Dữ liệu đội chưa tải xong. Vui lòng tải lại trang.'],
    ['Harap isi kedua skor prediksi!', 'Please enter both predicted scores!', 'Sila isi kedua-dua skor ramalan!', 'कृपया दोनों अनुमानित स्कोर दर्ज करें!', 'Pakilagay ang parehong hinulaang iskor!', 'Vui lòng nhập đủ tỷ số dự đoán cả hai đội!'],
    ['Prediksi berhasil disimpan!', 'Prediction saved successfully!', 'Ramalan berjaya disimpan!', 'भविष्यवाणी सफलतापूर्वक सहेजी गई!', 'Matagumpay na na-save ang hula!', 'Đã lưu dự đoán thành công!'],
    ['Tidak ada pendapatan tiket yang tertunda untuk diklaim.', 'No pending ticket revenue to claim.', 'Tiada pendapatan tiket tertunda untuk dituntut.', 'दावा करने के लिए कोई लंबित टिकट आय नहीं है।', 'Walang nakabinbing kita sa tiket na maaaring kunin.', 'Chưa có doanh thu vé nào để nhận.'],
    ['Pendapatan tiket stadion sedang dalam proses migrasi ke validasi server (Economy v2).', 'Stadium ticket revenue is currently migrating to server validation (Economy v2).', 'Pendapatan tiket stadium sedang dipindahkan ke pengesahan pelayan (Economy v2).', 'स्टेडियम टिकट राजस्व वर्तमान में सर्वर सत्यापन (Economy v2) में स्थानांतरित हो रहा है।', 'Ang kita sa tiket ng estadyum ay inililipat sa pagberipika ng server (Economy v2).', 'Doanh thu vé sân vận động đang chuyển sang xác thực máy chủ (Economy v2).'],
    ['Preset taktik tidak dapat diubah saat fase kunci H-1 jam match!', 'Tactic presets cannot be changed during the 1-hour pre-match lock!', 'Praset taktik tidak boleh ditukar semasa fasa kunci H-1 jam perlawanan!', 'मैच से 1 घंटे पहले लॉक चरण के दौरान टैक्टिक प्रीसेट नहीं बदले जा सकते!', 'Hindi mababago ang tactic preset habang naka-lock 1 oras bago ang laban!', 'Không thể đổi bộ chiến thuật trong thời gian khóa trước trận 1 tiếng!'],
    ['Preset dimuat! Klik Simpan.', 'Preset loaded! Click Save.', 'Praset dimuatkan! Klik Simpan.', 'प्रीसेट लोड हो गया! सेव पर क्लिक करें।', 'Na-load ang preset! I-click ang I-save.', 'Đã tải bộ chiến thuật! Nhấn Lưu để áp dụng.'],
    ['Tim tidak ditemukan', 'Team not found', 'Pasukan tidak ditemui', 'टीम नहीं मिली', 'Hindi nahanap ang koponan', 'Không tìm thấy đội'],
    ['Gagal terhubung ke server, buka di tab baru atau klik Coba Lagi sebelum merekrut staff.', 'Failed to connect to server, open in a new tab or click Try Again before recruiting staff.', 'Gagal menyambung ke pelayan, buka di tab baharu atau klik Cuba Lagi sebelum merekrut staf.', 'सर्वर से कनेक्ट होने में विफल, स्टाफ की भर्ती से पहले नए टैब में खोलें या पुनः प्रयास करें पर क्लिक करें।', 'Nabigong kumonekta sa server, buksan sa bagong tab o subukan muli bago mag-recruit.', 'Không thể kết nối máy chủ, hãy mở ở tab mới hoặc bấm Thử lại trước khi tuyển nhân sự.'],
    ['Gagal terhubung ke server, buka di tab baru', 'Failed to connect to server, open in a new tab', 'Gagal menyambung ke pelayan, buka di tab baharu', 'सर्वर से कनेक्ट होने में विफल, नए टैब में खोलें', 'Nabigong kumonekta sa server, buksan sa bagong tab', 'Không thể kết nối máy chủ, hãy mở ở tab mới'],
    ['Data tim belum siap.', 'Team data is not ready yet.', 'Data pasukan belum bersedia.', 'टीम डेटा अभी तैयार नहीं है।', 'Hindi pa handa ang datos ng koponan.', 'Dữ liệu đội chưa sẵn sàng.'],
    ['Gold tidak cukup untuk membeli pemain ini!', 'Not enough Gold to buy this player!', 'Gold tidak mencukupi untuk membeli pemain ini!', 'इस खिलाड़ी को खरीदने के लिए पर्याप्त गोल्ड नहीं है!', 'Hindi sapat ang Gold upang bilhin ang manlalarong ito!', 'Không đủ Gold để mua tuyển thủ này!'],
    ['Profit', 'Profit', 'Untung', 'लाभ', 'Kita', 'Có lãi'],
    ['Belum ada riwayat pendanaan. Pilih paket & kirim bukti transfer pertama Anda.', 'No funding history yet. Choose a package & submit your first transfer proof.', 'Belum ada sejarah pembiayaan. Pilih pakej & hantar bukti pindahan pertama anda.', 'अभी कोई फंडिंग इतिहास नहीं है। पैकेज चुनें और पहला ट्रांसफर प्रमाण भेजें।', 'Wala pang kasaysayan ng pagpopondo. Pumili ng pakete at magsumite ng resibo.', 'Chưa có lịch sử nạp quỹ. Hãy chọn gói và gửi chứng từ chuyển khoản đầu tiên.'],
    ['Pertandingan Selesai!', 'Match Completed!', 'Perlawanan Selesai!', 'मैच पूरा हुआ!', 'Tapos na ang Laban!', 'Trận đấu Kết thúc!'],
    ['Reward (Validasi Server):', 'Reward (Server Validated):', 'Ganjaran (Disahkan Pelayan):', 'पुरस्कार (सर्वर सत्यापित):', 'Premyo (Beripikado ng Server):', 'Phần thưởng (Máy chủ Xác thực):'],
    ['Energi Terpakai:', 'Energy Used:', 'Tenaga Digunakan:', 'उपयोग की गई ऊर्जा:', 'Nagamit na Enerhiya:', 'Năng lượng Đã dùng:'],
    ['Harap centang persetujuan Terms dan Privacy Policy dulu', 'Please check the Terms and Privacy Policy agreement first', 'Sila tandakan persetujuan Terma dan Dasar Privasi dahulu', 'कृपया पहले नियम और गोपनीयता नीति की सहमति पर टिक करें', 'Pakilagay muna ang tsek sa pagsang-ayon sa Terms at Privacy Policy', 'Vui lòng đánh dấu đồng ý Điều khoản và Chính sách bảo mật trước']
  ];

  // Safe static innerHTML translations for paragraphs/list items with inline tags (strong, em, a, code)
  var RAW_HTML_ROWS = [
    [
      'Belum punya akun? <a href="#" onclick="showRegister()">Register di sini</a>',
      'Don\'t have an account? <a href="#" onclick="showRegister()">Register here</a>',
      'Belum ada akaun? <a href="#" onclick="showRegister()">Daftar di sini</a>',
      'खाता नहीं है? <a href="#" onclick="showRegister()">यहाँ रजिस्टर करें</a>',
      'Wala pang account? <a href="#" onclick="showRegister()">Magparehistro dito</a>',
      'Chưa có tài khoản? <a href="#" onclick="showRegister()">Đăng ký tại đây</a>'
    ],
    [
      'Sudah punya akun? <a href="#" onclick="showLogin()">Login di sini</a>',
      'Already have an account? <a href="#" onclick="showLogin()">Login here</a>',
      'Sudah ada akaun? <a href="#" onclick="showLogin()">Log masuk di sini</a>',
      'पहले से खाता है? <a href="#" onclick="showLogin()">यहाँ लॉगिन करें</a>',
      'May account ka na ba? <a href="#" onclick="showLogin()">Mag-login dito</a>',
      'Đã có tài khoản? <a href="#" onclick="showLogin()">Đăng nhập tại đây</a>'
    ],
    [
      '<strong>Rasio Konversi:</strong> 1 USD = 4000 Currency untuk pemain. Contoh: Jika Anda menyelesaikan survei senilai 0.50 USD, Anda mendapat 2000 Currency di akun EsportBos. 60% masuk ke platform untuk biaya server, domain, dan pengembangan game.',
      '<strong>Conversion Rate:</strong> 1 USD = 4000 Currency for players. Example: If you complete a survey for 0.50 USD, you get 2000 Currency in your EsportBos account. 60% goes to the platform to pay for server, domain and game development.',
      '<strong>Kadar Pertukaran:</strong> 1 USD = 4000 Currency untuk pemain. Contoh: Jika anda melengkapkan tinjauan 0.50 USD, anda mendapat 2000 Currency dalam akaun EsportBos anda. 60% disalurkan kepada platform untuk kos pelayan, domain dan pembangunan permainan.',
      '<strong>रूपांतरण दर:</strong> खिलाड़ियों के लिए 1 USD = 4000 करेंसी। उदाहरण: यदि आप 0.50 USD का सर्वे पूरा करते हैं, तो आपको अपने EsportBos खाते में 2000 करेंसी मिलती है। 60% सर्वर, डोमेन और गेम विकास के लिए प्लेटफ़ॉर्म को जाता है।',
      '<strong>Halaga ng Palitan:</strong> 1 USD = 4000 Currency para sa mga manlalaro. Halimbawa: Kung makakumpleto ka ng survey para sa 0.50 USD, makakakuha ka ng 2000 Currency sa iyong EsportBos account. 60% ay mapupunta sa platform para sa bayad sa server, domain at pagpapaunlad ng laro.',
      '<strong>Tỷ giá Quy đổi:</strong> 1 USD = 4000 Currency cho người chơi. Ví dụ: Nếu bạn hoàn thành một khảo sát trị giá 0,50 USD, bạn sẽ nhận được 2000 Currency vào tài khoản EsportBos. 60% dành cho nền tảng để chi trả máy chủ, tên miền và phát triển trò chơi.'
    ],
    [
      'Setiap 15 hari EsportBos mengadakan kontes untuk memberi hadiah kepada 3 pemain teratas yang paling banyak menghasilkan dari menyelesaikan offer. Kontes dimulai tanggal 1 dan 15 setiap bulan selama 2 minggu. Jika ingin berpartisipasi, cek halaman offer <a href="offers.html">di sini</a>.',
      'Every 15 days EsportBos hosts a contest to award the top 3 players that earn the most from completing offers. The contest starts on the 1st and 15th of every month and lasts for 2 weeks. If you want to participate, check the offers page <a href="offers.html">here</a>.',
      'Setiap 15 hari EsportBos menganjurkan peraduan untuk memberi ganjaran kepada 3 pemain teratas yang paling banyak menjana daripada melengkapkan tawaran. Peraduan bermula pada 1hb dan 15hb setiap bulan selama 2 minggu. Untuk menyertai, semak halaman tawaran <a href="offers.html">di sini</a>.',
      'हर 15 दिनों में EsportBos शीर्ष 3 खिलाड़ियों को पुरस्कृत करने के लिए एक प्रतियोगिता आयोजित करता है जो ऑफ़र पूरा करके सबसे अधिक कमाते हैं। प्रतियोगिता हर महीने की 1 और 15 तारीख को शुरू होती है और 2 सप्ताह तक चलती है। भाग लेने के लिए <a href="offers.html">यहाँ</a> ऑफ़र पेज देखें।',
      'Tuwing 15 araw, nagho-host ang EsportBos ng paligsahan upang gantimpalaan ang nangungunang 3 manlalaro na kumita ng pinakamarami mula sa pagkumpleto ng mga offer. Nagsisimula ang paligsahan tuwing ika-1 at ika-15 ng bawat buwan sa loob ng 2 linggo. Tingnan ang pahina ng mga offer <a href="offers.html">dito</a>.',
      'Mỗi 15 ngày EsportBos tổ chức cuộc thi trao thưởng cho 3 người chơi đứng đầu kiếm được nhiều nhất từ việc hoàn thành ưu đãi. Cuộc thi bắt đầu vào ngày 1 và ngày 15 hằng tháng trong 2 tuần. Để tham gia, hãy xem trang ưu đãi <a href="offers.html">tại đây</a>.'
    ],
    [
      'Pilih 1 pemain untuk dilatih hari ini. Maksimal <strong>1 Sesi Latihan / hari</strong> (Reset 00:00 London) untuk menaikkan skill <strong>+1 poin</strong>. Jika tidak latihan hari ini, skill pemain otomatis turun <strong>-1 poin</strong> keesokan harinya.',
      'Select 1 player to train today. Max <strong>1 Training Session / day</strong> (Reset 00:00 London) to raise skill <strong>+1 point</strong>. Skipping today\'s training automatically reduces player skill by <strong>-1 point</strong> the next day.',
      'Pilih 1 pemain untuk dilatih hari ini. Maksimum <strong>1 Sesi Latihan / hari</strong> (Tetapan Semula 00:00 London) untuk menaikkan kemahiran <strong>+1 mata</strong>. Jika tidak berlatih hari ini, kemahiran pemain turun secara automatik <strong>-1 mata</strong> keesokan harinya.',
      'आज प्रशिक्षण के लिए 1 खिलाड़ी चुनें। कौशल को <strong>+1 अंक</strong> बढ़ाने के लिए अधिकतम <strong>1 प्रशिक्षण सत्र / दिन</strong> (00:00 लंदन रीसेट)। आज प्रशिक्षण न करने पर अगले दिन खिलाड़ी का कौशल स्वचालित रूप से <strong>-1 अंक</strong> कम हो जाएगा।',
      'Pumili ng 1 manlalaro na sasanayin ngayon. Pinakamataas na <strong>1 Sesyon ng Pagsasanay / araw</strong> (Reset 00:00 London) upang tumaas ang skill nang <strong>+1 puntos</strong>. Kung hindi magsasagawa ng pagsasanay ngayon, awtomatikong bababa ang skill nang <strong>-1 puntos</strong> kinabukasan.',
      'Chọn 1 tuyển thủ để luyện tập hôm nay. Tối đa <strong>1 Buổi Luyện tập / ngày</strong> (Đặt lại 00:00 London) để tăng kỹ năng <strong>+1 điểm</strong>. Nếu không luyện tập hôm nay, kỹ năng tuyển thủ sẽ tự động giảm <strong>-1 điểm</strong> vào ngày hôm sau.'
    ],
    [
      'Batas: <strong>1 Match / hari</strong> • Reward: <strong>1.000 Currency</strong> • Biaya Energi: <strong>10–20%</strong> • Jadwal Match Harian: <strong>20:00 London</strong> (Taktik dikunci 19:00)',
      'Limit: <strong>1 Match / day</strong> • Reward: <strong>1,000 Currency</strong> • Energy Cost: <strong>10–20%</strong> • Daily Match Time: <strong>20:00 London</strong> (Tactics locked 19:00)',
      'Had: <strong>1 Perlawanan / hari</strong> • Ganjaran: <strong>1,000 Currency</strong> • Kos Tenaga: <strong>10–20%</strong> • Jadual Harian: <strong>20:00 London</strong> (Taktik dikunci 19:00)',
      'सीमा: <strong>1 मैच / दिन</strong> • पुरस्कार: <strong>1,000 करेंसी</strong> • ऊर्जा लागत: <strong>10–20%</strong> • दैनिक मैच समय: <strong>20:00 लंदन</strong> (रणनीति 19:00 को लॉक)',
      'Limitasyon: <strong>1 Laban / araw</strong> • Premyo: <strong>1,000 Currency</strong> • Gastos sa Enerhiya: <strong>10–20%</strong> • Araw-araw na Laban: <strong>20:00 London</strong> (Lock ng Taktika 19:00)',
      'Giới hạn: <strong>1 Trận / ngày</strong> • Phần thưởng: <strong>1.000 Currency</strong> • Tiêu hao Năng lượng: <strong>10–20%</strong> • Giờ đấu Hằng ngày: <strong>20:00 London</strong> (Khóa chiến thuật 19:00)'
    ],
    [
      'Notifikasi drop-down muncul 1 jam sebelum jadwal. Melewatkan jadwal menurunkan <strong>-15% Energi</strong> &amp; <strong>-1 Skill</strong>.',
      'Drop-down reminder appears 1 hour before schedule. Missing a meal drops <strong>-15% Energy</strong> &amp; <strong>-1 Skill</strong>.',
      'Pemberitahuan juntai bawah muncul 1 jam sebelum jadual. Terlepas waktu makan mengurangkan <strong>-15% Tenaga</strong> &amp; <strong>-1 Kemahiran</strong>.',
      'निर्धारित समय से 1 घंटे पहले ड्रॉप-डाउन सूचना आती है। भोजन छूटने पर <strong>-15% ऊर्जा</strong> और <strong>-1 कौशल</strong> कम होता है।',
      'Lumalabas ang drop-down na paalala 1 oras bago ang iskedyul. Ang pagliban sa pagkain ay nagbabawas ng <strong>-15% Enerhiya</strong> at <strong>-1 Skill</strong>.',
      'Thông báo thả xuống xuất hiện trước giờ ăn 1 tiếng. Bỏ lỡ bữa ăn sẽ giảm <strong>-15% Năng lượng</strong> &amp; <strong>-1 Kỹ năng</strong>.'
    ],
    [
      'Isi <strong>Nomor Referensi</strong> transaksi atau <strong>Upload Foto Struk</strong> di bawah ini.',
      'Enter transaction <strong>Reference Number</strong> or <strong>Upload Receipt Photo</strong> below.',
      'Isi <strong>Nombor Rujukan</strong> transaksi atau <strong>Muat Naik Foto Resit</strong> di bawah.',
      'नीचे लेनदेन <strong>संदर्भ संख्या</strong> भरें या <strong>रसीद फ़ोटो अपलोड</strong> करें।',
      'Ilagay ang <strong>Reference Number</strong> ng transaksyon o <strong>Mag-upload ng Larawan ng Resibo</strong> sa ibaba.',
      'Điền <strong>Mã Tham chiếu</strong> giao dịch hoặc <strong>Tải lên Ảnh Biên lai</strong> ở bên dưới.'
    ],
    [
      'Pastikan Anda mengirim <strong>USDT jaringan Solana (SPL)</strong>.',
      'Make sure you send <strong>USDT on the Solana (SPL) network</strong>.',
      'Pastikan anda menghantar <strong>USDT rangkaian Solana (SPL)</strong>.',
      'सुनिश्चित करें कि आप <strong>सोलाना (SPL) नेटवर्क पर USDT</strong> भेज रहे हैं।',
      'Tiyaking nagpapadala ka ng <strong>USDT sa Solana (SPL) network</strong>.',
      'Đảm bảo bạn gửi <strong>USDT qua mạng Solana (SPL)</strong>.'
    ],
    [
      'Setelah transaksi sukses, tempelkan <strong>TXID (Transaction Hash)</strong> di bawah ini.',
      'Once the transaction succeeds, paste the <strong>TXID (Transaction Hash)</strong> below.',
      'Selepas transaksi berjaya, tampal <strong>TXID (Transaction Hash)</strong> di bawah.',
      'लेनदेन सफल होने के बाद, नीचे <strong>TXID (ट्रांज़ैक्शन हैश)</strong> पेस्ट करें।',
      'Kapag matagumpay ang transaksyon, i-paste ang <strong>TXID (Transaction Hash)</strong> sa ibaba.',
      'Sau khi giao dịch thành công, hãy dán <strong>TXID (Transaction Hash)</strong> vào bên dưới.'
    ],
    // Privacy.html & Terms.html key English HTML blocks
    [
      'Kebijakan Privasi ini menjelaskan bagaimana EsportBos dan Solok Studio mengumpulkan, menggunakan, menyimpan, dan melindungi informasi saat Anda memainkan game simulasi manajemen klub esports gratis kami.',
      'This Privacy Policy describes how <strong>EsportBos</strong> and <strong>Solok Studio</strong> collect, use, store, and protect information when you play our free-to-play esports club simulation game.',
      'Dasar Privasi ini menerangkan bagaimana <strong>EsportBos</strong> dan <strong>Solok Studio</strong> mengumpul, mengguna, menyimpan, dan melindungi maklumat apabila anda bermain permainan simulasi kelab esports percuma kami.',
      'यह गोपनीयता नीति बताती है कि जब आप हमारा निःशुल्क ईस्पोर्ट्स क्लब सिमुलेशन गेम खेलते हैं तो <strong>EsportBos</strong> और <strong>Solok Studio</strong> जानकारी कैसे एकत्र, उपयोग, संग्रहीत और सुरक्षित करते हैं।',
      'Inilalarawan ng Patakaran sa Privacy na ito kung paano kinokolekta, ginagamit, iniimbak, at pinoprotektahan ng <strong>EsportBos</strong> at <strong>Solok Studio</strong> ang impormasyon kapag nilalaro mo ang aming libreng esports club simulation game.',
      'Chính sách Bảo mật này mô tả cách <strong>EsportBos</strong> và <strong>Solok Studio</strong> thu thập, sử dụng, lưu trữ và bảo vệ thông tin khi bạn chơi trò chơi mô phỏng quản lý câu lạc bộ esports miễn phí của chúng tôi.'
    ],
    [
      'Dengan mengakses atau memainkan EsportBos, game simulasi manajemen esports gratis yang dioperasikan oleh Solok Studio, Anda setuju untuk mematuhi Syarat & Ketentuan ini serta Kebijakan Privasi kami.',
      'By accessing or playing <strong>EsportBos</strong>, a free-to-play esports management simulation operated by <strong>Solok Studio</strong>, you agree to comply with these Terms of Service and our Privacy Policy.',
      'Dengan mengakses atau bermain <strong>EsportBos</strong>, simulasi pengurusan esports percuma yang dikendalikan oleh <strong>Solok Studio</strong>, anda bersetuju untuk mematuhi Syarat Perkhidmatan ini dan Dasar Privasi kami.',
      '<strong>Solok Studio</strong> द्वारा संचालित निःशुल्क ईस्पोर्ट्स प्रबंधन सिमुलेशन <strong>EsportBos</strong> तक पहुँचने या खेलने से, आप इन सेवा की शर्तों और हमारी गोपनीयता नीति का पालन करने के लिए सहमत होते हैं।',
      'Sa pag-access o paglalaro ng <strong>EsportBos</strong>, isang libreng esports management simulation na pinamamahalaan ng <strong>Solok Studio</strong>, sumasang-ayon kang sumunod sa Mga Tuntunin ng Serbisyo na ito at sa aming Patakaran sa Privacy.',
      'Bằng việc truy cập hoặc chơi <strong>EsportBos</strong>, trò chơi mô phỏng quản lý esports miễn phí do <strong>Solok Studio</strong> vận hành, bạn đồng ý tuân thủ Điều khoản Dịch vụ này và Chính sách Bảo mật của chúng tôi.'
    ],
    [
      'Saat Anda mendaftar dan bermain di <strong>EsportBos</strong> (dikelola oleh <strong>Solok Studio</strong>), kami hanya mengumpulkan informasi yang dibutuhkan untuk menjalankan permainan secara adil dan andal:',
      'When you register and play on <strong>EsportBos</strong> (operated by <strong>Solok Studio</strong>), we collect only the information needed to operate the game fairly and reliably:',
      'Apabila anda mendaftar dan bermain di <strong>EsportBos</strong> (dikendalikan oleh <strong>Solok Studio</strong>), kami hanya mengumpul maklumat yang diperlukan untuk mengendalikan permainan dengan adil dan boleh dipercayai:',
      'जब आप <strong>EsportBos</strong> (<strong>Solok Studio</strong> द्वारा संचालित) पर पंजीकरण करते हैं और खेलते हैं, तो हम केवल वही जानकारी एकत्र करते हैं जो गेम को निष्पक्ष और विश्वसनीय रूप से चलाने के लिए आवश्यक है:',
      'Kapag nagparehistro ka at naglaro sa <strong>EsportBos</strong> (pinamamahalaan ng <strong>Solok Studio</strong>), kinokolekta lang namin ang impormasyong kailangan upang mapatakbo nang patas at maaasahan ang laro:',
      'Khi bạn đăng ký và chơi trên <strong>EsportBos</strong> (vận hành bởi <strong>Solok Studio</strong>), chúng tôi chỉ thu thập những thông tin cần thiết để vận hành trò chơi một cách công bằng và ổn định:'
    ],
    [
      '<strong>Informasi Akun:</strong> Alamat email, Firebase User ID (UID), username manajer, nama klub, dan kode negara opsional.',
      '<strong>Account Information:</strong> Your email address, Firebase User ID (UID), chosen manager username, club name, and optional country code.',
      '<strong>Maklumat Akaun:</strong> Alamat e-mel anda, Firebase User ID (UID), nama pengguna pengurus pilihan, nama kelab, dan kod negara pilihan.',
      '<strong>खाता जानकारी:</strong> आपका ईमेल पता, Firebase यूज़र आईडी (UID), चुना गया मैनेजर यूज़रनेम, क्लब का नाम, और वैकल्पिक देश कोड।',
      '<strong>Impormasyon ng Account:</strong> Ang iyong email address, Firebase User ID (UID), napiling username ng manager, pangalan ng club, at opsyonal na country code.',
      '<strong>Thông tin Tài khoản:</strong> Địa chỉ email, Firebase User ID (UID), tên quản lý bạn chọn, tên câu lạc bộ và mã quốc gia tùy chọn.'
    ],
    [
      '<strong>Data Permainan & Ekonomi:</strong> Roster tim, taktik, log latihan, hasil pertandingan, status energi, serta saldo virtual Currency / Gold / Diamond.',
      '<strong>Gameplay & Economy Data:</strong> Team roster, tactics, training logs, match results, energy state, and virtual Currency / Gold / Diamond balances.',
      '<strong>Data Permainan & Ekonomi:</strong> Senarai pasukan, taktik, log latihan, keputusan perlawanan, status tenaga, dan baki Currency / Gold / Diamond maya.',
      '<strong>गेमप्ले और अर्थव्यवस्था डेटा:</strong> टीम रोस्टर, रणनीति, प्रशिक्षण लॉग, मैच परिणाम, ऊर्जा स्थिति, और वर्चुअल करेंसी / गोल्ड / डायमंड शेष।',
      '<strong>Datos ng Gameplay at Ekonomiya:</strong> Roster ng koponan, taktika, mga log ng pagsasanay, resulta ng laban, estado ng enerhiya, at balanse ng virtual Currency / Gold / Diamond.',
      '<strong>Dữ liệu Lối chơi & Kinh tế:</strong> Đội hình, chiến thuật, nhật ký tập luyện, kết quả trận đấu, trạng thái năng lượng và số dư Currency / Gold / Diamond ảo.'
    ],
    [
      '<strong>Data Teknis & Keamanan:</strong> Alamat IP, user-agent browser, dan pengenal perangkat yang digunakan khusus untuk pemeriksaan keamanan, anti-bot, serta pencegahan VPN atau penyalahgunaan multi-akun.',
      '<strong>Technical & Security Data:</strong> IP address, browser user-agent, and device identifiers used strictly for security checks, anti-bot enforcement, and preventing VPN or multi-account abuse.',
      '<strong>Data Teknikal & Keselamatan:</strong> Alamat IP, ejen pengguna pelayar, dan pengecam peranti yang digunakan khas untuk semakan keselamatan, penguatkuasaan anti-bot, dan mencegah penyalahgunaan VPN atau pelbagai akaun.',
      '<strong>तकनीकी और सुरक्षा डेटा:</strong> IP पता, ब्राउज़र यूज़र-एजेंट, और डिवाइस पहचानकर्ता जिनका उपयोग केवल सुरक्षा जांच, एंटी-बॉट प्रवर्तन, और VPN या एकाधिक खाता दुरुपयोग को रोकने के लिए किया जाता है।',
      '<strong>Teknikal at Seguridad na Datos:</strong> IP address, browser user-agent, at mga device identifier na mahigpit na ginagamit para sa pagsusuri sa seguridad, anti-bot, at pag-iwas sa pang-aabuso gamit ang VPN o maraming account.',
      '<strong>Dữ liệu Kỹ thuật & Bảo mật:</strong> Địa chỉ IP, user-agent trình duyệt và mã nhận dạng thiết bị chỉ dùng cho kiểm tra bảo mật, chống bot và ngăn chặn gian lận VPN hoặc nhiều tài khoản.'
    ],
    [
      'EsportBos menggunakan <strong>Google Firebase</strong> (Firebase Authentication dan Cloud Firestore) untuk mengelola sesi login pemain, profil, tim, dan catatan payout offer, bersama layanan PostgreSQL/Supabase untuk integritas buku besar transaksi. Data Anda diproses semata-mata untuk menjalankan fitur permainan dan mencegah penipuan. Kami tidak pernah menjual email atau detail akun pribadi Anda kepada pihak ketiga.',
      'EsportBos uses <strong>Google Firebase</strong> (Firebase Authentication and Cloud Firestore) to manage player sign-in sessions, profiles, teams, and offer payout records, along with PostgreSQL/Supabase services for transaction ledger integrity. Your data is processed solely to deliver game functionality and prevent fraud. We never sell your personal email or private account details to third parties.',
      'EsportBos menggunakan <strong>Google Firebase</strong> (Firebase Authentication dan Cloud Firestore) untuk mengurus sesi log masuk pemain, profil, pasukan, dan rekod bayaran tawaran, bersama perkhidmatan PostgreSQL/Supabase untuk integriti lejar transaksi. Data anda diproses semata-mata untuk menyediakan fungsi permainan dan mencegah penipuan. Kami tidak pernah menjual e-mel atau butiran akaun peribadi anda kepada pihak ketiga.',
      'EsportBos खिलाड़ी साइन-इन सत्र, प्रोफ़ाइल, टीम और ऑफ़र भुगतान रिकॉर्ड प्रबंधित करने के लिए <strong>Google Firebase</strong> (Firebase Authentication और Cloud Firestore) का उपयोग करता है, साथ ही लेनदेन लेजर अखंडता के लिए PostgreSQL/Supabase सेवाओं का उपयोग करता है। आपका डेटा केवल गेम कार्यक्षमता प्रदान करने और धोखाधड़ी रोकने के लिए संसाधित किया जाता है। हम कभी भी आपका व्यक्तिगत ईमेल या निजी खाता विवरण तीसरे पक्ष को नहीं बेचते हैं।',
      'Gumagamit ang EsportBos ng <strong>Google Firebase</strong> (Firebase Authentication at Cloud Firestore) upang pamahalaan ang mga sign-in session, profile, koponan, at rekord ng payout sa mga offer, kasama ang mga serbisyong PostgreSQL/Supabase para sa integridad ng ledger ng transaksyon. Pinoproseso lamang ang iyong datos upang maihatid ang mga feature ng laro at maiwasan ang panloloko. Hindi namin kailanman ibinebenta ang iyong personal na email o pribadong detalye ng account sa mga third party.',
      'EsportBos sử dụng <strong>Google Firebase</strong> (Firebase Authentication và Cloud Firestore) để quản lý phiên đăng nhập, hồ sơ, đội tuyển và lịch sử thanh toán ưu đãi, cùng với dịch vụ PostgreSQL/Supabase nhằm đảm bảo tính toàn vẹn của sổ cái giao dịch. Dữ liệu của bạn chỉ được xử lý để cung cấp tính năng trò chơi và phòng chống gian lận. Chúng tôi không bao giờ bán email cá nhân hay thông tin tài khoản riêng tư cho bên thứ ba.'
    ],
    [
      'Di halaman <a href="offers.html">Offers</a>, pemain dapat memilih mengikuti survei opsional dari <strong>TheoremReach</strong>. Saat Anda membuka TheoremReach, Firebase UID Anda diteruskan sebagai parameter <code>user_id</code> agar TheoremReach dapat memberi tahu server kami jika Anda memperoleh hadiah Currency dalam game. Jawaban survei yang Anda kirimkan tunduk pada kebijakan privasi TheoremReach. Partisipasi sepenuhnya opsional.',
      'On the <a href="offers.html">Offers</a> page, players may choose to participate in optional surveys provided by <strong>TheoremReach</strong>. When you open TheoremReach, your Firebase UID is passed as a <code>user_id</code> parameter so TheoremReach can notify our server if you earn an in-game Currency reward. Any survey answers you submit on TheoremReach are governed by TheoremReach\'s own privacy policy. Participation is completely optional.',
      'Di halaman <a href="offers.html">Offers</a>, pemain boleh memilih untuk menyertai tinjauan pilihan daripada <strong>TheoremReach</strong>. Apabila anda membuka TheoremReach, Firebase UID anda dihantar sebagai parameter <code>user_id</code> supaya TheoremReach boleh memaklumkan pelayan kami jika anda memperoleh ganjaran Currency dalam permainan. Sebarang jawapan tinjauan tertakluk kepada dasar privasi TheoremReach sendiri. Penyertaan adalah sepenuhnya pilihan.',
      '<a href="offers.html">Offers</a> पेज पर, खिलाड़ी <strong>TheoremReach</strong> द्वारा प्रदान किए गए वैकल्पिक सर्वेक्षणों में भाग लेने का विकल्प चुन सकते हैं। जब आप TheoremReach खोलते हैं, तो आपका Firebase UID एक <code>user_id</code> पैरामीटर के रूप में भेजा जाता है ताकि यदि आप इन-गेम करेंसी पुरस्कार जीतते हैं तो TheoremReach हमारे सर्वर को सूचित कर सके। TheoremReach पर आपके द्वारा दिए गए किसी भी उत्तर पर TheoremReach की अपनी गोपनीयता नीति लागू होती है। भागीदारी पूरी तरह से वैकल्पिक है।',
      'Sa pahina ng <a href="offers.html">Offers</a>, maaaring pumili ang mga manlalaro na lumahok sa mga opsyonal na survey mula sa <strong>TheoremReach</strong>. Kapag binuksan mo ang TheoremReach, ipinapasa ang iyong Firebase UID bilang <code>user_id</code> parameter upang maabisuhan ng TheoremReach ang aming server kung nakakuha ka ng gantimpalang Currency sa laro. Ang anumang sagot mo sa survey ay saklaw ng sariling patakaran sa privacy ng TheoremReach. Ganap na opsyonal ang paglahok.',
      'Tại trang <a href="offers.html">Ưu đãi</a>, người chơi có thể tùy chọn tham gia khảo sát từ <strong>TheoremReach</strong>. Khi mở TheoremReach, Firebase UID của bạn sẽ được truyền qua tham số <code>user_id</code> để TheoremReach thông báo cho máy chủ khi bạn nhận thưởng Currency. Mọi câu trả lời khảo sát trên TheoremReach tuân theo chính sách bảo mật riêng của họ. Việc tham gia hoàn toàn tự nguyện.'
    ],
    [
      'Kami menggunakan cookie penting dan penyimpanan lokal browser untuk menjaga sesi login Firebase dan preferensi game Anda. Agar EsportBos tetap gratis dimainkan, kami juga bermitra dengan jaringan iklan termasuk <strong>Google AdSense</strong> dan <strong>Adsterra</strong>, yang dapat menempatkan cookie untuk menayangkan iklan relevan dan mengukur tayangan.',
      'We use essential cookies and browser local storage to maintain your Firebase login session and game preferences. To keep EsportBos free to play, we also work with advertising partners including <strong>Google AdSense</strong> and <strong>Adsterra</strong>, which may place cookies to serve relevant ads and measure impressions.',
      'Kami menggunakan kuki penting dan storan tempatan pelayar untuk mengekalkan sesi log masuk Firebase dan keutamaan permainan anda. Untuk mengekalkan EsportBos percuma dimainkan, kami juga bekerjasama dengan rakan pengiklanan termasuk <strong>Google AdSense</strong> dan <strong>Adsterra</strong>, yang mungkin meletakkan kuki untuk memaparkan iklan yang relevan dan mengukur tera.',
      'हम आपके Firebase लॉगिन सत्र और गेम प्राथमिकताओं को बनाए रखने के लिए आवश्यक कुकीज़ और ब्राउज़र स्थानीय संग्रहण का उपयोग करते हैं। EsportBos को मुफ़्त रखने के लिए, हम <strong>Google AdSense</strong> और <strong>Adsterra</strong> सहित विज्ञापन भागीदारों के साथ भी काम करते हैं, जो प्रासंगिक विज्ञापन दिखाने और इंप्रेशन मापने के लिए कुकीज़ रख सकते हैं।',
      'Gumagamit kami ng mahahalagang cookie at browser local storage upang mapanatili ang iyong Firebase login session at mga kagustuhan sa laro. Upang manatiling libre laruin ang EsportBos, nakikipagtulungan din kami sa mga kasosyo sa pag-aanunsyo kabilang ang <strong>Google AdSense</strong> at <strong>Adsterra</strong>, na maaaring maglagay ng cookie upang magpakita ng mga angkop na ad at sukatin ang mga impression.',
      'Chúng tôi sử dụng cookie thiết yếu và bộ nhớ cục bộ trình duyệt để duy trì phiên đăng nhập Firebase và tùy chọn trò chơi. Để duy trì EsportBos miễn phí, chúng tôi cũng hợp tác với các đối tác quảng cáo gồm <strong>Google AdSense</strong> và <strong>Adsterra</strong>, họ có thể đặt cookie để hiển thị quảng cáo phù hợp và đo lường lượt hiển thị.'
    ],
    [
      'Anda dapat mengelola atau memilih keluar dari iklan yang dipersonalisasi melalui <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Pengaturan Iklan Google</a> atau <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>, atau menonaktifkan cookie di pengaturan browser Anda.',
      'You can manage or opt out of personalized advertising through <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> or <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>, or disable cookies in your browser settings.',
      'Anda boleh mengurus atau menarik diri daripada pengiklanan diperibadikan melalui <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Tetapan Iklan Google</a> atau <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>, atau melumpuhkan kuki dalam tetapan pelayar anda.',
      'आप <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> या <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a> के माध्यम से वैयक्तिकृत विज्ञापन प्रबंधित या ऑप्ट-आउट कर सकते हैं, या अपनी ब्राउज़र सेटिंग्स में कुकीज़ अक्षम कर सकते हैं।',
      'Maaari mong pamahalaan o mag-opt out sa naka-personalize na pag-aanunsyo sa pamamagitan ng <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> o <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>, o i-disable ang mga cookie sa mga setting ng iyong browser.',
      'Bạn có thể quản lý hoặc từ chối quảng cáo cá nhân hóa qua <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> hoặc <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>, hoặc tắt cookie trong cài đặt trình duyệt.'
    ],
    [
      'Untuk menegakkan <a href="terms.html">Terms of Service</a> kami, log teknis dapat ditinjau secara otomatis untuk mendeteksi penggunaan VPN/proxy, bot otomatis, atau banyak akun yang dioperasikan oleh satu individu. Akun yang melanggar aturan ini dapat dibatasi atau ditangguhkan.',
      'To uphold our <a href="terms.html">Terms of Service</a>, technical logs may be reviewed automatically to detect VPN/proxy usage, automated bots, or multiple accounts operated by a single individual. Accounts violating these rules may be restricted or suspended.',
      'Untuk menegakkan <a href="terms.html">Syarat Perkhidmatan</a> kami, log teknikal boleh disemak secara automatik untuk mengesan penggunaan VPN/proksi, bot automatik, atau pelbagai akaun yang dikendalikan oleh satu individu. Akaun yang melanggar peraturan ini boleh disekat atau digantung.',
      'हमारी <a href="terms.html">सेवा की शर्तों</a> को बनाए रखने के लिए, VPN/प्रॉक्सी उपयोग, स्वचालित बॉट्स या एक व्यक्ति द्वारा संचालित कई खातों का पता लगाने के लिए तकनीकी लॉग की स्वचालित रूप से समीक्षा की जा सकती है। इन नियमों का उल्लंघन करने वाले खातों को प्रतिबंधित या निलंबित किया जा सकता है।',
      'Upang ipatupad ang aming <a href="terms.html">Mga Tuntunin ng Serbisyo</a>, maaaring awtomatikong suriin ang mga teknikal na log upang matukoy ang paggamit ng VPN/proxy, automated bots, o maraming account na pinapatakbo ng iisang tao. Ang mga lumalabag ay maaaring limitahan o suspindihin.',
      'Để thực thi <a href="terms.html">Điều khoản Dịch vụ</a>, nhật ký kỹ thuật có thể được rà soát tự động nhằm phát hiện việc dùng VPN/proxy, bot tự động hoặc nhiều tài khoản do một cá nhân vận hành. Tài khoản vi phạm có thể bị hạn chế hoặc đình chỉ.'
    ],
    [
      'Anda berhak meminta akses, perbaikan, atau penghapusan data akun Anda kapan saja dengan menghubungi email dukungan kami. EsportBos tidak ditujukan untuk anak di bawah usia 13 tahun, dan kami tidak secara sadar mengumpulkan informasi pribadi dari anak di bawah 13 tahun.',
      "You may request access to, correction of, or deletion of your account data at any time by contacting our support email. EsportBos is not intended for children under the age of 13, and we do not knowingly collect personal information from children under 13.",
      'Anda boleh meminta akses, pembetulan, atau pemadaman data akaun anda pada bila-bila masa dengan menghubungi e-mel sokongan kami. EsportBos tidak ditujukan untuk kanak-kanak di bawah umur 13 tahun, dan kami tidak mengumpul maklumat peribadi kanak-kanak di bawah 13 tahun dengan sengaja.',
      'आप हमारे सहायता ईमेल पर संपर्क करके किसी भी समय अपने खाता डेटा तक पहुंच, सुधार या हटाने का अनुरोध कर सकते हैं। EsportBos 13 वर्ष से कम आयु के बच्चों के लिए नहीं है, और हम जानबूझकर 13 वर्ष से कम आयु के बच्चों से व्यक्तिगत जानकारी एकत्र नहीं करते हैं।',
      'Maaari kang humiling ng access, pagwawasto, o pagtanggal ng datos ng iyong account anumang oras sa pamamagitan ng pakikipag-ugnayan sa aming support email. Ang EsportBos ay hindi nakalaan para sa mga batang wala pang 13 taong gulang, at hindi kami sinasadyang nangongolekta ng personal na impormasyon mula sa kanila.',
      'Bạn có thể yêu cầu truy cập, chỉnh sửa hoặc xóa dữ liệu tài khoản bất cứ lúc nào bằng cách liên hệ email hỗ trợ của chúng tôi. EsportBos không dành cho trẻ em dưới 13 tuổi và chúng tôi không cố ý thu thập thông tin cá nhân từ trẻ em dưới 13 tuổi.'
    ],
    [
      'Jika Anda memiliki pertanyaan mengenai Kebijakan Privasi ini atau pengelolaan data Anda, silakan hubungi <strong>Solok Studio</strong> di <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'If you have any questions about this Privacy Policy or how your data is handled, please contact <strong>Solok Studio</strong> at <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'Jika anda mempunyai sebarang soalan mengenai Dasar Privasi ini atau bagaimana data anda dikendalikan, sila hubungi <strong>Solok Studio</strong> di <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'यदि आपके पास इस गोपनीयता नीति या आपके डेटा के प्रबंधन के बारे में कोई प्रश्न हैं, तो कृपया <strong>Solok Studio</strong> से <a href="mailto:support@esportbos.com">support@esportbos.com</a> पर संपर्क करें।',
      'Kung mayroon kang anumang katanungan tungkol sa Patakaran sa Privacy na ito o kung paano pinangangasiwaan ang iyong datos, makipag-ugnayan sa <strong>Solok Studio</strong> sa <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'Nếu bạn có bất kỳ câu hỏi nào về Chính sách Bảo mật này hoặc cách xử lý dữ liệu, vui lòng liên hệ <strong>Solok Studio</strong> qua <a href="mailto:support@esportbos.com">support@esportbos.com</a>.'
    ],
    [
      'Selamat datang di <strong>EsportBos</strong> (dikelola oleh <strong>Solok Studio</strong>). EsportBos adalah game simulasi manajemen klub esports online gratis. Dengan membuat akun, menjelajahi halaman, atau mengikuti pertandingan dan aktivitas di situs ini, Anda setuju terikat oleh Syarat & Ketentuan ini serta <a href="privacy.html">Kebijakan Privasi</a> kami.',
      'Welcome to <strong>EsportBos</strong> (operated by <strong>Solok Studio</strong>). EsportBos is a free online esports club simulation game. By creating an account, browsing pages, or participating in matches and activities on the site, you agree to be bound by these Terms of Service and our <a href="privacy.html">Privacy Policy</a>.',
      'Selamat datang ke <strong>EsportBos</strong> (dikendalikan oleh <strong>Solok Studio</strong>). EsportBos ialah permainan simulasi kelab esports dalam talian percuma. Dengan mencipta akaun, melayari halaman, atau menyertai perlawanan dan aktiviti di laman ini, anda bersetuju untuk terikat dengan Syarat Perkhidmatan ini dan <a href="privacy.html">Dasar Privasi</a> kami.',
      '<strong>EsportBos</strong> (<strong>Solok Studio</strong> द्वारा संचालित) में आपका स्वागत है। EsportBos एक निःशुल्क ऑनलाइन ईस्पोर्ट्स क्लब सिमुलेशन गेम है। खाता बनाकर, पेज ब्राउज़ करके, या साइट पर मैचों और गतिविधियों में भाग लेकर, आप इन सेवा की शर्तों और हमारी <a href="privacy.html">गोपनीयता नीति</a> से बंधे होने के लिए सहमत होते हैं।',
      'Maligayang pagdating sa <strong>EsportBos</strong> (pinamamahalaan ng <strong>Solok Studio</strong>). Ang EsportBos ay isang libreng online esports club simulation game. Sa paggawa ng account o pagsali sa mga laban at aktibidad sa site, sumasang-ayon kang sumunod sa Mga Tuntunin ng Serbisyo at sa aming <a href="privacy.html">Patakaran sa Privacy</a>.',
      'Chào mừng bạn đến với <strong>EsportBos</strong> (vận hành bởi <strong>Solok Studio</strong>). EsportBos là trò chơi mô phỏng quản lý câu lạc bộ esports trực tuyến miễn phí. Bằng cách tạo tài khoản, duyệt trang hoặc tham gia các trận đấu và hoạt động trên trang web, bạn đồng ý bị ràng buộc bởi Điều khoản Dịch vụ này và <a href="privacy.html">Chính sách Bảo mật</a> của chúng tôi.'
    ],
    [
      'Pendaftaran pemain, autentikasi, dan penyimpanan profil klub didukung oleh <strong>Google Firebase</strong> (Firebase Authentication dan Cloud Firestore) bersama buku besar game di sisi server. Anda bertanggung jawab menjaga kerahasiaan kredensial login dan memastikan keakuratan informasi akun.',
      'Player registration, authentication, and club profile storage are powered by <strong>Google Firebase</strong> (Firebase Authentication and Cloud Firestore) alongside server-side game ledgers. You are responsible for safeguarding your login credentials and ensuring accurate account information.',
      'Pendaftaran pemain, pengesahan, dan penyimpanan profil kelab dikuasakan oleh <strong>Google Firebase</strong> (Firebase Authentication dan Cloud Firestore) bersama lejar permainan di sisi pelayan. Anda bertanggungjawab melindungi kelayakan log masuk dan memastikan maklumat akaun yang tepat.',
      'खिलाड़ी पंजीकरण, प्रमाणीकरण और क्लब प्रोफ़ाइल संग्रहण सर्वर-साइड गेम लेजर के साथ <strong>Google Firebase</strong> (Firebase Authentication और Cloud Firestore) द्वारा संचालित हैं। आप अपने लॉगिन विवरण की सुरक्षा और सटीक खाता जानकारी सुनिश्चित करने के लिए जिम्मेदार हैं।',
      'Ang pagpaparehistro ng manlalaro, authentication, at imbakan ng profile ng club ay pinapagana ng <strong>Google Firebase</strong> (Firebase Authentication at Cloud Firestore) kasama ang mga server-side ledger. Ikaw ang responsable sa pag-iingat ng iyong login credentials at pagtiyak ng tamang impormasyon sa account.',
      'Việc đăng ký người chơi, xác thực và lưu trữ hồ sơ câu lạc bộ được vận hành bởi <strong>Google Firebase</strong> (Firebase Authentication và Cloud Firestore) cùng sổ cái phía máy chủ. Bạn có trách nhiệm bảo mật thông tin đăng nhập và đảm bảo thông tin tài khoản chính xác.'
    ],
    [
      'Item dalam game, statistik, trofi, dan saldo virtual—termasuk <strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—adalah elemen permainan virtual semata di dalam EsportBos (seperti untuk latihan, item energi konsumsi, fasilitas klub, dan transfer).',
      'In-game items, stats, trophies, and virtual balances—including <strong>Currency</strong>, <strong>Gold</strong>, and <strong>Diamond</strong>—are purely virtual gameplay elements used inside EsportBos (such as training, consumable energy items, club facilities, and transfers).',
      'Item dalam permainan, statistik, trofi, dan baki maya—termasuk <strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—hanyalah elemen permainan maya semata-mata yang digunakan di dalam EsportBos (seperti latihan, item tenaga, kemudahan kelab, dan pemindahan).',
      'इन-गेम आइटम, आँकड़े, ट्रॉफी और वर्चुअल बैलेंस—जिनमें <strong>करेंसी</strong>, <strong>गोल्ड</strong> और <strong>डायमंड</strong> शामिल हैं—पूरी तरह से EsportBos के भीतर उपयोग किए जाने वाले वर्चुअल गेमप्ले तत्व हैं (जैसे प्रशिक्षण, ऊर्जा आइटम, क्लब सुविधाएं और ट्रांसफर)।',
      'Ang mga in-game item, estadistika, tropeo, at virtual na balanse—kabilang ang <strong>Currency</strong>, <strong>Gold</strong>, at <strong>Diamond</strong>—ay mga virtual na elemento lamang ng laro sa loob ng EsportBos (tulad ng pagsasanay, energy items, pasilidad ng club, at paglipat).',
      'Vật phẩm, chỉ số, cúp và số dư ảo trong game—bao gồm <strong>Currency</strong>, <strong>Gold</strong> và <strong>Diamond</strong>—chỉ là yếu tố trò chơi ảo dùng trong EsportBos (như luyện tập, vật phẩm hồi năng lượng, cơ sở vật chất và chuyển nhượng).'
    ],
    [
      '<strong>Mata Wang Virtual tidak memiliki nilai uang nyata atau nilai tunai</strong>, bukan merupakan alat pembayaran sah atau investasi keuangan, dan tidak dapat dijual atau ditukar dengan uang tunai di luar aturan resmi platform. Solok Studio berhak menyeimbangkan ulang tarif game, hadiah, dan harga item kapan saja untuk menjaga stabilitas ekonomi permainan.',
      '<strong>Virtual Currency has no real-world monetary or cash value</strong>, does not constitute legal tender or a financial investment, and cannot be sold or exchanged for cash outside the official rules of the platform. Solok Studio reserves the right to rebalance game rates, rewards, and item prices at any time to preserve game economy stability.',
      '<strong>Mata Wang Maya tiada nilai wang sebenar atau nilai tunai</strong>, tidak merupakan wang sah atau pelaburan kewangan, dan tidak boleh dijual atau ditukar dengan wang tunai di luar peraturan rasmi platform. Solok Studio berhak mengimbangi semula kadar permainan, ganjaran, dan harga item pada bila-bila masa demi kestabilan ekonomi permainan.',
      '<strong>वर्चुअल करेंसी का वास्तविक दुनिया में कोई मौद्रिक या नकद मूल्य नहीं है</strong>, यह कानूनी निविदा या वित्तीय निवेश नहीं है, और प्लेटफ़ॉर्म के आधिकारिक नियमों के बाहर इसे नकदी के लिए बेचा या बदला नहीं जा सकता है। Solok Studio गेम अर्थव्यवस्था की स्थिरता के लिए किसी भी समय दरों, पुरस्कारों और कीमतों को संतुलित करने का अधिकार सुरक्षित रखता है।',
      '<strong>Walang tunay na halagang salapi o cash ang Virtual Currency</strong>, hindi ito legal na salapi o pinansyal na pamumuhunan, at hindi maaaring ibenta o ipalit sa cash sa labas ng opisyal na panuntunan ng platform. May karapatan ang Solok Studio na baguhin ang mga rate, premyo, at presyo anumang oras para sa katatagan ng ekonomiya ng laro.',
      '<strong>Tiền ảo không có giá trị tiền tệ hay tiền mặt ngoài đời thực</strong>, không phải tiền pháp định hay khoản đầu tư tài chính, và không thể mua bán hay quy đổi thành tiền mặt ngoài quy định chính thức của nền tảng. Solok Studio có quyền điều chỉnh lại tỷ giá, phần thưởng và giá vật phẩm bất cứ lúc nào để giữ ổn định kinh tế game.'
    ],
    [
      'EsportBos menyediakan offer wall pihak ketiga opsional seperti <strong>TheoremReach</strong> agar pemain dapat mengisi survei secara sukarela untuk mendapatkan bonus Currency dalam game. Partisipasi dalam survei dan offer <strong>sepenuhnya opsional</strong> dan tidak pernah diwajibkan untuk bermain EsportBos.',
      'EsportBos integrates optional third-party offer walls such as <strong>TheoremReach</strong> so players can voluntarily complete surveys to earn bonus in-game Currency. Participation in surveys and offers is <strong>completely optional</strong> and is never required to play EsportBos.',
      'EsportBos menyepadukan dinding tawaran pihak ketiga pilihan seperti <strong>TheoremReach</strong> supaya pemain boleh melengkapkan tinjauan secara sukarela untuk mendapat bonus Currency dalam permainan. Penyertaan dalam tinjauan dan tawaran adalah <strong>sepenuhnya pilihan</strong> dan tidak pernah diwajibkan untuk bermain EsportBos.',
      'EsportBos <strong>TheoremReach</strong> जैसी वैकल्पिक तृतीय-पक्ष ऑफ़र वॉल को एकीकृत करता है ताकि खिलाड़ी स्वेच्छा से सर्वे पूरा करके बोनस इन-गेम करेंसी कमा सकें। सर्वे और ऑफ़र में भाग लेना <strong>पूरी तरह से वैकल्पिक</strong> है और EsportBos खेलने के लिए कभी अनिवार्य नहीं है।',
      'Isinasama ng EsportBos ang mga opsyonal na third-party offer wall tulad ng <strong>TheoremReach</strong> upang kusang makasagot ng mga survey ang mga manlalaro para makakuha ng bonus na Currency. Ang pagsali sa mga survey at offer ay <strong>ganap na opsyonal</strong> at hindi kailanman kailangan upang makapaglaro ng EsportBos.',
      'EsportBos tích hợp tường ưu đãi bên thứ ba tùy chọn như <strong>TheoremReach</strong> để người chơi tự nguyện hoàn thành khảo sát và nhận thêm Currency trong game. Việc tham gia khảo sát và ưu đãi là <strong>hoàn toàn tự nguyện</strong> và không bao giờ bắt buộc để chơi EsportBos.'
    ],
    [
      '<strong>Dilarang VPN atau Proxy:</strong> Menggunakan VPN, proxy, Tor, atau alat pemalsu lokasi untuk menyembunyikan alamat IP asli Anda—terutama saat mengakses survei, pertandingan, atau fitur hadiah—melanggar aturan game secara tegas.',
      '<strong>No VPNs or Proxies:</strong> Using VPNs, proxies, Tor, or location-spoofing tools to mask your real IP address—especially when accessing surveys, matches, or reward features—is strictly against game rules.',
      '<strong>Tiada VPN atau Proksi:</strong> Menggunakan VPN, proksi, Tor, atau alat penyamaran lokasi untuk menyembunyikan alamat IP sebenar anda—terutama semasa mengakses tinjauan, perlawanan, atau ciri ganjaran—adalah dilarang keras.',
      '<strong>VPN या प्रॉक्सी की अनुमति नहीं:</strong> अपना वास्तविक IP पता छिपाने के लिए VPN, प्रॉक्सी, Tor या लोकेशन स्पूफिंग टूल का उपयोग करना—विशेष रूप से सर्वे, मैच या पुरस्कार सुविधाओं के दौरान—गेम नियमों के सख्त खिलाफ है।',
      '<strong>Walang VPN o Proxy:</strong> Mahigpit na ipinagbabawal ang paggamit ng VPN, proxy, Tor, o mga tool sa pagtatago ng lokasyon upang ikubli ang iyong tunay na IP address—lalo na sa pag-access ng mga survey, laban, o gantimpala.',
      '<strong>Cấm VPN hoặc Proxy:</strong> Nghiêm cấm sử dụng VPN, proxy, Tor hoặc công cụ giả mạo vị trí để che giấu địa chỉ IP thật của bạn—đặc biệt khi truy cập khảo sát, trận đấu hoặc tính năng nhận thưởng.'
    ],
    [
      '<strong>Dilarang Bot atau Otomatisasi:</strong> Menggunakan skrip, auto-clicker, browser headless, atau klien yang dimodifikasi untuk mengotomatisasi pertandingan, latihan, atau offer adalah dilarang.',
      '<strong>No Bots or Automation:</strong> Using scripts, auto-clickers, headless browsers, or modified clients to automate matches, training, or offers is prohibited.',
      '<strong>Tiada Bot atau Automasi:</strong> Menggunakan skrip, pengklik automatik, pelayar tanpa kepala, atau klien yang diubah suai untuk mengautomasikan perlawanan, latihan, atau tawaran adalah dilarang.',
      '<strong>बॉट या स्वचालन की अनुमति नहीं:</strong> मैच, प्रशिक्षण या ऑफ़र को स्वचालित करने के लिए स्क्रिप्ट, ऑटो-क्लिकर, हेडलेस ब्राउज़र या संशोधित क्लाइंट का उपयोग प्रतिबंधित है।',
      '<strong>Walang Bot o Automation:</strong> Ipinagbabawal ang paggamit ng mga script, auto-clicker, headless browser, o binagong kliyente upang i-automate ang mga laban, pagsasanay, o offer.',
      '<strong>Cấm Bot hoặc Tự động hóa:</strong> Nghiêm cấm dùng kịch bản, auto-clicker, trình duyệt ẩn hoặc trình khách chỉnh sửa để tự động hóa trận đấu, luyện tập hoặc ưu đãi.'
    ],
    [
      '<strong>Dilarang Multi-Akun:</strong> Setiap individu hanya boleh mendaftar dan mengoperasikan <strong>satu akun</strong>. Membuat banyak akun untuk farming hadiah, memanipulasi kontes, atau menyalahgunakan sistem referral akan berakibat penangguhan akun seketika dan penyitaan seluruh saldo virtual.',
      '<strong>No Multiple Accounts:</strong> Each individual may register and operate only <strong>one account</strong>. Creating multiple accounts to farm rewards, manipulate contests, or abuse referral mechanics will result in immediate account suspension and forfeiture of all virtual balances.',
      '<strong>Tiada Pelbagai Akaun:</strong> Setiap individu hanya dibenarkan mendaftar dan mengendalikan <strong>satu akaun</strong> sahaja. Mencipta banyak akaun untuk menuai ganjaran, memanipulasi peraduan, atau menyalahgunakan rujukan akan menyebabkan penggantungan akaun serta-merta dan pelucuthakan semua baki maya.',
      '<strong>एकाधिक खातों की अनुमति नहीं:</strong> प्रत्येक व्यक्ति केवल <strong>एक खाता</strong> पंजीकृत और संचालित कर सकता है। पुरस्कार प्राप्त करने, प्रतियोगिताओं में हेरफेर करने या रेफ़रल प्रणाली का दुरुपयोग करने के लिए कई खाते बनाने पर खाता तुरंत निलंबित कर दिया जाएगा और सभी वर्चुअल बैलेंस जब्त कर लिए जाएंगे।',
      '<strong>Walang Maraming Account:</strong> Isang <strong>account lamang</strong> ang maaaring irehistro at patakbuhin ng bawat indibidwal. Ang paggawa ng maraming account upang mag-farm ng premyo, manipulahin ang mga paligsahan, o abusuhin ang referral ay magreresulta sa agarang suspensyon at pagbawi ng lahat ng virtual na balanse.',
      '<strong>Cấm Nhiều Tài khoản:</strong> Mỗi cá nhân chỉ được phép đăng ký và vận hành <strong>một tài khoản</strong> duy nhất. Việc tạo nhiều tài khoản để cày thưởng, thao túng cuộc thi hoặc lạm dụng giới thiệu sẽ bị khóa tài khoản ngay lập tức và tịch thu toàn bộ số dư ảo.'
    ],
    [
      'Jika ada pertanyaan mengenai Syarat & Ketentuan ini, silakan hubungi kami di <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'If you have questions regarding these Terms of Service, please contact us at <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'Jika anda mempunyai soalan mengenai Syarat Perkhidmatan ini, sila hubungi kami di <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'यदि इन सेवा की शर्तों के संबंध में आपके कोई प्रश्न हैं, तो कृपया हमसे <a href="mailto:support@esportbos.com">support@esportbos.com</a> पर संपर्क करें।',
      'Kung mayroon kang mga katanungan tungkol sa Mga Tuntunin ng Serbisyo na ito, makipag-ugnayan sa amin sa <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'Nếu bạn có thắc mắc về Điều khoản Dịch vụ này, vui lòng liên hệ chúng tôi qua <a href="mailto:support@esportbos.com">support@esportbos.com</a>.'
    ],
    [
      'EsportBos adalah game simulasi manajemen klub esports berbasis web yang menggabungkan strategi roster 5v5, pengelolaan finansial klub, pasar transfer pemain, serta ekonomi Play-to-Earn yang dirancang berkelanjutan oleh <strong>Solok Studio</strong>.',
      'EsportBos is a web-based esports club management simulation game combining 5v5 roster strategy, club financial management, player transfer market, and a sustainable Play-to-Earn economy designed by <strong>Solok Studio</strong>.',
      'EsportBos ialah permainan simulasi pengurusan kelab esports berasaskan web yang menggabungkan strategi senarai pemain 5v5, pengurusan kewangan kelab, pasaran pemindahan pemain, serta ekonomi Play-to-Earn mampan yang direka oleh <strong>Solok Studio</strong>.',
      'EsportBos एक वेब-आधारित ईस्पोर्ट्स क्लब प्रबंधन सिमुलेशन गेम है जो 5v5 रोस्टर रणनीति, क्लब वित्तीय प्रबंधन, खिलाड़ी ट्रांसफर मार्केट और <strong>Solok Studio</strong> द्वारा डिज़ाइन की गई एक टिकाऊ प्ले-टू-अर्न अर्थव्यवस्था को जोड़ता है।',
      'Ang EsportBos ay isang web-based na esports club management simulation game na pinagsasama ang estratehiya sa 5v5 roster, pamamahala ng pananalapi ng club, merkado ng paglipat ng manlalaro, at napapanatiling ekonomiyang Play-to-Earn na idinisenyo ng <strong>Solok Studio</strong>.',
      'EsportBos là trò chơi mô phỏng quản lý câu lạc bộ esports trên nền web kết hợp chiến thuật đội hình 5v5, quản lý tài chính CLB, thị trường chuyển nhượng tuyển thủ và nền kinh tế Play-to-Earn bền vững do <strong>Solok Studio</strong> thiết kế.'
    ],
    // shop-konsumsi.html header span
    [
      'Semua item dibeli pakai <strong>Currency</strong> (Daily Sink) • Server Time London',
      'All items purchased with <strong>Currency</strong> (Daily Sink) • London Server Time',
      'Semua item dibeli menggunakan <strong>Currency</strong> (Daily Sink) • Masa Pelayan London',
      'सभी आइटम <strong>Currency</strong> (दैनिक सिंक) से खरीदे जाते हैं • लंदन सर्वर समय',
      'Lahat ng item ay binibili gamit ang <strong>Currency</strong> (Daily Sink) • Oras ng Server sa London',
      'Mọi vật phẩm đều mua bằng <strong>Currency</strong> (Tiêu hao hằng ngày) • Giờ Máy chủ London'
    ],
    // pendanaan-klub.html pending verification notice
    [
      '⚠️ Saldo <strong>tidak langsung bertambah</strong> saat tombol diklik. Transaksi akan berstatus <strong>PENDING_VERIFICATION</strong> sampai Admin memverifikasi bukti transfer.',
      '⚠️ Balance is <strong>not credited immediately</strong> on submit. Your transaction remains <strong>PENDING_VERIFICATION</strong> until an Admin verifies your transfer proof.',
      '⚠️ Baki <strong>tidak ditambah serta-merta</strong> apabila diklik. Transaksi akan berstatus <strong>PENDING_VERIFICATION</strong> sehingga Pentadbir mengesahkan bukti pindahan.',
      '⚠️ सबमिट करने पर बैलेंस <strong>तुरंत नहीं जुड़ता है</strong>। एडमिन द्वारा ट्रांसफर प्रमाण सत्यापित होने तक लेनदेन <strong>PENDING_VERIFICATION</strong> स्थिति में रहेगा।',
      '⚠️ Hindi <strong>agad madadagdagan</strong> ang balanse pag-click. Mananatiling <strong>PENDING_VERIFICATION</strong> ang transaksyon hanggang ma-verify ng Admin ang resibo.',
      '⚠️ Số dư <strong>không cộng ngay lập tức</strong> khi bấm gửi. Giao dịch sẽ ở trạng thái <strong>PENDING_VERIFICATION</strong> cho tới khi Admin xác minh chứng từ chuyển khoản.'
    ],
    // admin.html Top-Up approve/reject paragraph
    [
      'Cek Nomor Referensi, Foto Struk, atau TXID Solana. Klik <strong>Approve</strong> untuk menambahkan Diamond + Bonus Gold lewat Ledger, atau <strong>Reject</strong> jika bukti palsu/tidak valid.',
      'Verify the Reference Number, Receipt Photo, or Solana TXID. Click <strong>Approve</strong> to credit Diamond + Bonus Gold via Ledger, or <strong>Reject</strong> if the proof is invalid/fake.',
      'Semak Nombor Rujukan, Foto Resit, atau TXID Solana. Klik <strong>Approve</strong> untuk menambah Diamond + Bonus Gold melalui Lejar, atau <strong>Reject</strong> jika bukti palsu/tidak sah.',
      'संदर्भ संख्या, रसीद फ़ोटो या सोलाना TXID जांचें। लेजर के माध्यम से डायमंड + बोनस गोल्ड जोड़ने के लिए <strong>Approve</strong> पर क्लिक करें, या प्रमाण अमान्य होने पर <strong>Reject</strong> करें।',
      'Suriin ang Reference Number, Larawan ng Resibo, o Solana TXID. I-click ang <strong>Approve</strong> upang idagdag ang Diamond + Bonus Gold sa Ledger, o <strong>Reject</strong> kung hindi wasto ang patunay.',
      'Kiểm tra Mã Tham chiếu, Ảnh Biên lai hoặc TXID Solana. Nhấn <strong>Approve</strong> để cộng Diamond + Gold thưởng qua Sổ cái, hoặc <strong>Reject</strong> nếu chứng từ không hợp lệ.'
    ],
    // terms.html Currency/Gold/Diamond prose paragraph
    [
      'Item dalam game, statistik, trofi, dan saldo virtual—termasuk <strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—adalah elemen permainan virtual semata yang digunakan di dalam EsportBos (seperti latihan, item konsumsi energi, fasilitas klub, dan transfer).',
      'In-game items, stats, trophies, and virtual balances—including <strong>Currency</strong>, <strong>Gold</strong>, and <strong>Diamond</strong>—are purely virtual gameplay elements used inside EsportBos (such as training, consumable energy items, club facilities, and transfers).',
      'Item dalam permainan, statistik, trofi, dan baki maya—termasuk <strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—adalah elemen permainan maya semata-mata yang digunakan dalam EsportBos (seperti latihan, item tenaga, kemudahan kelab, dan pemindahan).',
      'इन-गेम आइटम, आँकड़े, ट्रॉफियां और वर्चुअल बैलेंस—जिनमें <strong>Currency</strong>, <strong>Gold</strong>, और <strong>Diamond</strong> शामिल हैं—पूरी तरह से EsportBos के भीतर उपयोग होने वाले वर्चुअल गेमप्ले तत्व हैं।',
      'Ang mga in-game item, stats, tropeo, at virtual na balanse—kabilang ang <strong>Currency</strong>, <strong>Gold</strong>, at <strong>Diamond</strong>—ay mga virtual na elemento lamang sa loob ng EsportBos.',
      'Vật phẩm trong game, chỉ số, cúp và số dư ảo—gồm <strong>Currency</strong>, <strong>Gold</strong> và <strong>Diamond</strong>—chỉ là các yếu tố trò chơi ảo dùng bên trong EsportBos (như luyện tập, vật phẩm hồi năng lượng, cơ sở vật chất CLB và chuyển nhượng).'
    ],
    // about.html cards with inline tags
    [
      'Banyak game Play-to-Earn runtuh karena mencetak imbalan tanpa kendali. Solok Studio merancang EsportBos dengan sistem tiga lapis—<strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—yang diimbangi oleh pengeluaran operasional klub nyata seperti gaji skuad, perawatan stadion, akademi muda, biaya konsumsi harian, pajak pasar 5%, serta antrean verifikasi penarikan yang diaudit pada buku besar server permanen.',
      'Many Play-to-Earn games collapse due to unchecked reward inflation. Solok Studio designed EsportBos with a three-tier system—<strong>Currency</strong>, <strong>Gold</strong>, and <strong>Diamond</strong>—balanced by real club operating sinks such as squad salaries, stadium upkeep, youth academy, daily consumables, a 5% market tax, and audited withdrawal queues on a permanent server ledger.',
      'Banyak permainan Play-to-Earn gagal kerana mencetak ganjaran tanpa kawalan. Solok Studio mereka bentuk EsportBos dengan sistem tiga peringkat—<strong>Currency</strong>, <strong>Gold</strong>, dan <strong>Diamond</strong>—yang diimbangi kos operasi kelab sebenar seperti gaji skuad, penyelenggaraan stadium, akademi muda, penggunaan harian, cukai pasaran 5%, dan giliran pengeluaran diaudit pada lejar pelayan kekal.',
      'कई प्ले-टू-अर्न गेम अनियंत्रित पुरस्कार मुद्रास्फीति के कारण विफल हो जाते हैं। Solok Studio ने EsportBos को तीन-स्तरीय प्रणाली—<strong>Currency</strong>, <strong>Gold</strong>, और <strong>Diamond</strong>—के साथ डिज़ाइन किया है, जिसे स्क्वाड वेतन, स्टेडियम रखरखाव, यूथ अकादमी, दैनिक उपभोग, 5% मार्केट टैक्स और स्थायी सर्वर लेजर द्वारा संतुलित किया गया है।',
      'Maraming Play-to-Earn na laro ang bumabagsak dahil sa walang kontrol na inflation. Dinisenyo ng Solok Studio ang EsportBos na may tatlong antas—<strong>Currency</strong>, <strong>Gold</strong>, at <strong>Diamond</strong>—na binabalanse ng totoong gastusin sa club, buwis sa merkado na 5%, at permanenteng server ledger.',
      'Nhiều tựa game Play-to-Earn sụp đổ vì lạm phát phần thưởng mất kiểm soát. Solok Studio thiết kế EsportBos với hệ thống ba tầng—<strong>Currency</strong>, <strong>Gold</strong> và <strong>Diamond</strong>—cân bằng bởi các chi phí vận hành thực tế như lương đội, bảo trì sân vận động, học viện trẻ, tiêu hao hằng ngày, thuế thị trường 5% và hàng đợi rút tiền được kiểm toán trên sổ cái.'
    ],
    [
      'Seluruh siklus harian berjalan menggunakan jam server resmi <strong>Europe/London</strong>. Mulai dari reset harian pukul 00:00, pengurangan energi -2% per jam, 4 jadwal makan wajib, hingga penguncian taktik 1 jam sebelum pertandingan pukul 20:00—semuanya tervalidasi di server sehingga bebas manipulasi jam perangkat.',
      'The entire daily cycle runs on official <strong>Europe/London</strong> server time. From the 00:00 daily reset, -2% hourly energy drain, and 4 mandatory meal windows to tactics locking 1 hour before the 20:00 match—everything is server-validated and immune to local clock tampering.',
      'Keseluruhan kitaran harian berjalan mengikut masa pelayan rasmi <strong>Europe/London</strong>. Bermula dari tetapan semula 00:00, pengurangan tenaga -2% sejam, 4 jadual makan wajib, hingga penguncian taktik 1 jam sebelum perlawanan 20:00—semuanya disahkan pelayan.',
      'संपूर्ण दैनिक चक्र आधिकारिक <strong>Europe/London</strong> सर्वर समय पर चलता है। 00:00 रीसेट, -2% प्रति घंटा ऊर्जा क्षय, 4 अनिवार्य भोजन समय और 20:00 मैच से 1 घंटे पहले रणनीति लॉक—सब कुछ सर्वर-सत्यापित है।',
      'Ang buong araw-araw na siklo ay tumatakbo sa opisyal na oras ng server sa <strong>Europe/London</strong>. Mula 00:00 reset, -2% bawat oras na enerhiya, 4 na pagkain, hanggang lock ng taktika bago ang 20:00 laban—lahat ay beripikado ng server.',
      'Toàn bộ chu kỳ hằng ngày vận hành theo giờ máy chủ chính thức <strong>Europe/London</strong>. Từ đặt lại lúc 00:00, hao hụt -2% năng lượng mỗi giờ, 4 khung giờ ăn bắt buộc đến khóa chiến thuật trước trận 20:00—tất cả đều được máy chủ xác thực.'
    ],
    [
      'Autentikasi akun ditangani oleh Google Firebase dan dilindungi Cloudflare Turnstile, sedangkan seluruh saldo, inventaris konsumsi, hasil pertandingan, dan riwayat penarikan dicatat melalui backend PostgreSQL (Supabase) dengan aturan ledger <em>append-only</em> serta proteksi anti-bot dan anti-multi-akun.',
      'Account authentication is handled by Google Firebase and protected by Cloudflare Turnstile, while all balances, consumables inventory, match results, and withdrawal histories are recorded via a PostgreSQL (Supabase) backend with <em>append-only</em> ledger rules plus anti-bot and anti-multi-account protection.',
      'Pengesahan akaun dikendalikan oleh Google Firebase dan dilindungi Cloudflare Turnstile, manakala semua baki, inventori penggunaan, keputusan perlawanan, dan sejarah pengeluaran direkodkan melalui PostgreSQL (Supabase) dengan peraturan lejar <em>append-only</em> serta perlindungan anti-bot.',
      'खाता प्रमाणीकरण Google Firebase और Cloudflare Turnstile द्वारा सुरक्षित है, जबकि सभी बैलेंस, इन्वेंटरी, मैच परिणाम और निकासी इतिहास PostgreSQL (Supabase) बैकएंड में <em>append-only</em> लेजर नियमों के साथ दर्ज किए जाते हैं।',
      'Ang pagpapatunay ng account ay pinamamahalaan ng Google Firebase at Cloudflare Turnstile, habang ang lahat ng balanse, imbentaryo, at kasaysayan ay nakatala sa PostgreSQL (Supabase) na may <em>append-only</em> ledger at proteksyong anti-bot.',
      'Xác thực tài khoản được xử lý bởi Google Firebase và bảo vệ bởi Cloudflare Turnstile, trong khi toàn bộ số dư, kho tiêu hao, kết quả trận đấu và lịch sử rút tiền được ghi qua PostgreSQL (Supabase) với sổ cái <em>chỉ ghi thêm</em> cùng lớp chống bot và đa tài khoản.'
    ],
    // privacy-policy.html prose & table cells with inline tags
    [
      'Kebijakan Privasi ini berlaku untuk seluruh layanan pada situs <strong>EsportBos.com</strong> yang dikembangkan dan diproduksi oleh <strong>Solok Studio</strong>. Dengan mendaftar akun, masuk ke dashboard manajer, atau menggunakan fitur apa pun di EsportBos, Anda menyatakan telah membaca dan menyetujui praktik pengolahan data yang dijelaskan pada halaman ini.',
      'This Privacy Policy applies to all services on <strong>EsportBos.com</strong> developed and produced by <strong>Solok Studio</strong>. By registering an account, signing in to the manager dashboard, or using any feature on EsportBos, you confirm that you have read and agree to the data practices described on this page.',
      'Dasar Privasi ini terpakai kepada semua perkhidmatan di laman <strong>EsportBos.com</strong> yang dibangunkan dan diterbitkan oleh <strong>Solok Studio</strong>. Dengan mendaftar akaun atau menggunakan mana-mana ciri di EsportBos, anda bersetuju dengan amalan data di halaman ini.',
      'यह गोपनीयता नीति <strong>Solok Studio</strong> द्वारा विकसित <strong>EsportBos.com</strong> की सभी सेवाओं पर लागू होती है। खाता पंजीकृत करके या किसी भी सुविधा का उपयोग करके, आप इस पृष्ठ पर वर्णित डेटा प्रथाओं से सहमत होते हैं।',
      'Nalalapat ang Patakaran sa Privacy na ito sa lahat ng serbisyo sa <strong>EsportBos.com</strong> na ginawa ng <strong>Solok Studio</strong>. Sa paggawa ng account o paggamit ng platform, sumasang-ayon ka sa mga kasanayan sa datos na nakasaad dito.',
      'Chính sách Bảo mật này áp dụng cho toàn bộ dịch vụ tại <strong>EsportBos.com</strong> do <strong>Solok Studio</strong> phát triển. Khi đăng ký tài khoản hoặc sử dụng tính năng trên EsportBos, bạn xác nhận đã đọc và đồng ý với quy định xử lý dữ liệu tại đây.'
    ],
    [
      '<strong>Data Identitas & Akun:</strong> Alamat email, User ID (UID) Firebase, username manajer, nama klub, serta kode referral saat registrasi.',
      '<strong>Identity & Account Data:</strong> Email address, Firebase User ID (UID), manager username, club name, and referral code upon registration.',
      '<strong>Data Identiti & Akaun:</strong> Alamat e-mel, User ID (UID) Firebase, nama pengguna pengurus, nama kelab, serta kod rujukan semasa pendaftaran.',
      '<strong>पहचान और खाता डेटा:</strong> पंजीकरण के समय ईमेल पता, Firebase यूज़र ID (UID), मैनेजर यूज़रनेम, क्लब का नाम और रेफ़रल कोड।',
      '<strong>Datos ng Pagkakakilanlan at Account:</strong> Email address, Firebase UID, username ng manager, pangalan ng club, at referral code.',
      '<strong>Dữ liệu Danh tính & Tài khoản:</strong> Địa chỉ email, Firebase User ID (UID), tên quản lý, tên CLB và mã giới thiệu khi đăng ký.'
    ],
    [
      '<strong>Data Permainan & Aktivitas Klub:</strong> Susunan roster pemain, statistik latihan, taktik formasi 5v5, riwayat pertandingan harian, energi, jadwal makan, inventaris konsumsi, peringkat liga, serta catatan transaksi saldo (<em>Currency, Gold, Diamond</em>) di buku besar server.',
      '<strong>Gameplay & Club Activity Data:</strong> Player roster lineup, training stats, 5v5 tactics formation, daily match history, energy, meal schedules, consumables inventory, league rank, and ledger balance transactions (<em>Currency, Gold, Diamond</em>).',
      '<strong>Data Permainan & Aktiviti Kelab:</strong> Barisan pemain, statistik latihan, taktik formasi 5v5, sejarah perlawanan harian, tenaga, jadual makan, inventori penggunaan, kedudukan liga, serta rekod transaksi baki (<em>Currency, Gold, Diamond</em>) dalam lejar pelayan.',
      '<strong>गेमप्ले और क्लब गतिविधि डेटा:</strong> खिलाड़ी रोस्टर, प्रशिक्षण आँकड़े, 5v5 रणनीति फ़ॉर्मेशन, दैनिक मैच इतिहास, ऊर्जा, भोजन समय, इन्वेंटरी, लीग रैंक और सर्वर लेजर बैलेंस लेनदेन (<em>Currency, Gold, Diamond</em>)।',
      '<strong>Datos ng Gameplay at Aktibidad ng Club:</strong> Lineup ng roster, stats ng pagsasanay, 5v5 taktika, kasaysayan ng laban, enerhiya, iskedyul ng pagkain, imbentaryo, at talaan ng balanse (<em>Currency, Gold, Diamond</em>).',
      '<strong>Dữ liệu Lối chơi & Hoạt động CLB:</strong> Đội hình tuyển thủ, chỉ số tập luyện, chiến thuật 5v5, lịch sử trận đấu hằng ngày, năng lượng, lịch ăn, túi đồ tiêu hao, thứ hạng giải và sổ cái giao dịch (<em>Currency, Gold, Diamond</em>).'
    ],
    [
      '<strong>Data Verifikasi & Transaksi (Top-Up / Withdraw):</strong> Bukti transaksi top-up (referensi DANA / QRIS atau TXID jaringan Solana), alamat dompet penarikan, serta data verifikasi identitas (KYC) apabila Anda mengajukan penarikan saldo (<em>withdraw</em>) sesuai batas ketentuan.',
      '<strong>Verification & Transaction Data (Top-Up / Withdraw):</strong> Top-up transaction proofs (DANA / QRIS reference or Solana TXID), withdrawal wallet address, and KYC identity verification data when submitting a withdrawal request.',
      '<strong>Data Pengesahan & Transaksi (Tambah Nilai / Pengeluaran):</strong> Bukti transaksi tambah nilai (rujukan DANA / QRIS atau TXID rangkaian Solana), alamat dompet pengeluaran, serta data pengesahan identiti (KYC) apabila memohon pengeluaran (<em>withdraw</em>).',
      '<strong>सत्यापन और लेनदेन डेटा (टॉप-अप / निकासी):</strong> टॉप-अप प्रमाण (DANA / QRIS संदर्भ या सोलाना TXID), निकासी वॉलेट पता, और निकासी अनुरोध करने पर KYC पहचान सत्यापन डेटा।',
      '<strong>Datos ng Pagberipika at Transaksyon (Top-Up / Withdraw):</strong> Patunay ng top-up (DANA / QRIS reference o Solana TXID), withdrawal wallet address, at KYC verification data kapag humihiling ng <em>withdraw</em>.',
      '<strong>Dữ liệu Xác minh & Giao dịch (Nạp / Rút):</strong> Chứng từ nạp tiền (mã DANA / QRIS hoặc TXID Solana), địa chỉ ví rút tiền và dữ liệu xác minh danh tính (KYC) khi gửi yêu cầu rút số dư.'
    ],
    [
      '<strong>Data Teknis & Anti-Kecurangan:</strong> Alamat IP, jenis peramban (<em>user-agent</em>), pengenal perangkat (<em>device fingerprint/ID</em>), serta cap waktu sinkronisasi jam server untuk mendeteksi skrip otomatisasi, bot, atau kepemilikan banyak akun (<em>multi-accounting</em>).',
      '<strong>Technical & Anti-Cheat Data:</strong> IP address, browser type (<em>user-agent</em>), device identifier (<em>device fingerprint/ID</em>), and server time sync timestamps to detect automation scripts, bots, or <em>multi-accounting</em>.',
      '<strong>Data Teknikal & Anti-Penipuan:</strong> Alamat IP, jenis pelayar (<em>user-agent</em>), pengecam peranti (<em>device fingerprint/ID</em>), serta cap masa pelayan untuk mengesan skrip automasi, bot, atau pemilikan banyak akaun (<em>multi-accounting</em>).',
      '<strong>तकनीकी और एंटी-चीट डेटा:</strong> ऑटोमेशन स्क्रिप्ट, बॉट्स या <em>multi-accounting</em> का पता लगाने के लिए IP पता, ब्राउज़र प्रकार (<em>user-agent</em>), डिवाइस पहचानकर्ता (<em>device fingerprint/ID</em>) और सर्वर समय स्टैम्प।',
      '<strong>Datos na Teknikal at Anti-Cheat:</strong> IP address, uri ng browser (<em>user-agent</em>), <em>device fingerprint/ID</em>, at mga server timestamp upang matukoy ang mga bot o <em>multi-accounting</em>.',
      '<strong>Dữ liệu Kỹ thuật & Chống Gian lận:</strong> Địa chỉ IP, loại trình duyệt (<em>user-agent</em>), định danh thiết bị (<em>device fingerprint/ID</em>) và dấu thời gian máy chủ nhằm phát hiện bot hoặc <em>đa tài khoản</em>.'
    ],
    [
      'Melakukan audit transaksi pada <em>immutable ledger</em> untuk mencegah duplikasi saldo, manipulasi ekonomi, maupun penyalahgunaan sistem.',
      'Auditing transactions on an <em>immutable ledger</em> to prevent balance duplication, economy manipulation, or system abuse.',
      'Menjalankan audit transaksi pada <em>immutable ledger</em> bagi mengelakkan pertindihan baki, manipulasi ekonomi, atau penyalahgunaan sistem.',
      'बैलेंस दोहराव, आर्थिक हेरफेर या सिस्टम दुरुपयोग को रोकने के लिए <em>immutable ledger</em> पर लेनदेन का ऑडिट करना।',
      'Pag-audit ng mga transaksyon sa <em>immutable ledger</em> upang maiwasan ang pagdoble ng balanse o pang-aabuso sa sistema.',
      'Kiểm toán giao dịch trên <em>sổ cái bất biến</em> để ngăn chặn trùng lặp số dư, thao túng kinh tế hoặc lạm dụng hệ thống.'
    ],
    [
      'Menayangkan iklan yang relevan untuk mendukung keberlanjutan server dan ekonomi permainan gratis (<em>Free-to-Play</em> / <em>Play-to-Earn</em>).',
      'Serving relevant ads to support server sustainability and the <em>Free-to-Play</em> / <em>Play-to-Earn</em> game economy.',
      'Memaparkan iklan yang relevan untuk menyokong kelestarian pelayan dan ekonomi permainan percuma (<em>Free-to-Play</em> / <em>Play-to-Earn</em>).',
      'सर्वर स्थिरता और <em>Free-to-Play</em> / <em>Play-to-Earn</em> गेम अर्थव्यवस्था का समर्थन करने के लिए प्रासंगिक विज्ञापन दिखाना।',
      'Pagpapakita ng mga angkop na ad upang suportahan ang server at ekonomiyang <em>Free-to-Play</em> / <em>Play-to-Earn</em>.',
      'Hiển thị quảng cáo phù hợp nhằm duy trì máy chủ và nền kinh tế trò chơi miễn phí (<em>Free-to-Play</em> / <em>Play-to-Earn</em>).'
    ],
    [
      'EsportBos menggunakan <strong>cookies</strong> dan penyimpanan lokal peramban (<em>localStorage</em> / <em>sessionStorage</em>) untuk mempertahankan sesi login Firebase, menyimpan preferensi tampilan, mencatat pengenal keamanan perangkat (<code>esportbos_device_id</code>), dan memfasilitasi penayangan iklan pihak ketiga.',
      'EsportBos uses <strong>cookies</strong> and browser local storage (<em>localStorage</em> / <em>sessionStorage</em>) to maintain your Firebase login session, store display preferences, record the security device identifier (<code>esportbos_device_id</code>), and deliver third-party ads.',
      'EsportBos menggunakan <strong>kuki</strong> dan storan tempatan pelayar (<em>localStorage</em> / <em>sessionStorage</em>) untuk mengekalkan sesi log masuk Firebase, menyimpan keutamaan paparan, merekod pengecam peranti (<code>esportbos_device_id</code>), dan menyokong paparan iklan pihak ketiga.',
      'EsportBos आपके Firebase लॉगिन सत्र को बनाए रखने, प्राथमिकताएं सहेजने, सुरक्षा डिवाइस ID (<code>esportbos_device_id</code>) रिकॉर्ड करने और तृतीय-पक्ष विज्ञापन दिखाने के लिए <strong>कुकीज़</strong> और <em>localStorage</em> / <em>sessionStorage</em> का उपयोग करता है।',
      'Gumagamit ang EsportBos ng <strong>cookies</strong> at browser storage (<em>localStorage</em> / <em>sessionStorage</em>) upang panatilihin ang iyong Firebase login session, itala ang <code>esportbos_device_id</code>, at maghatid ng mga ad.',
      'EsportBos sử dụng <strong>cookie</strong> và bộ nhớ cục bộ (<em>localStorage</em> / <em>sessionStorage</em>) để duy trì phiên đăng nhập Firebase, lưu tùy chọn hiển thị, ghi mã thiết bị (<code>esportbos_device_id</code>) và hỗ trợ hiển thị quảng cáo bên thứ ba.'
    ],
    [
      'Penyimpanan relasional ekonomi, saldo, inventaris, riwayat match harian, dan buku besar permanen (<em>ledger</em>).',
      'Relational storage for economy, balances, inventory, daily match history, and permanent <em>ledger</em>.',
      'Storan hubungan bagi ekonomi, baki, inventori, sejarah perlawanan harian, dan buku lejar kekal (<em>ledger</em>).',
      'अर्थव्यवस्था, बैलेंस, इन्वेंटरी, दैनिक मैच इतिहास और स्थायी <em>ledger</em> के लिए रिलेशनल स्टोरेज।',
      'Relational storage para sa ekonomiya, balanse, imbentaryo, kasaysayan ng laban, at permanenteng <em>ledger</em>.',
      'Lưu trữ dữ liệu quan hệ cho kinh tế, số dư, túi đồ, lịch sử trận đấu hằng ngày và <em>sổ cái</em> vĩnh viễn.'
    ],
    [
      'Penayangan format iklan banner, native, dan gerbang iklan (<em>Social Bar</em>) sebelum pertandingan/latihan.',
      'Display of banner, native, and ad gate (<em>Social Bar</em>) formats prior to matches/training.',
      'Paparan format iklan sepanduk, natif, dan gerbang iklan (<em>Social Bar</em>) sebelum perlawanan/latihan.',
      'मैच/प्रशिक्षण से पहले बैनर, नेटिव और विज्ञापन गेट (<em>Social Bar</em>) प्रारूपों का प्रदर्शन।',
      'Pagpapakita ng banner, native, at ad gate (<em>Social Bar</em>) bago ang mga laban o pagsasanay.',
      'Hiển thị quảng cáo banner, tự nhiên và cổng quảng cáo (<em>Social Bar</em>) trước trận đấu/luyện tập.'
    ],
    [
      'Pengguna dapat memilih keluar (<em>opt-out</em>) dari iklan yang dipersonalisasi dengan mengunjungi halaman <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Pengaturan Iklan Google (Google Ads Settings)</a> atau mengunjungi <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a> untuk mengelola preferensi iklan dari penyedia pihak ketiga lainnya.',
      'Users may <em>opt out</em> of personalized advertising by visiting <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> or visiting <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a> to manage preferences from other third-party providers.',
      'Pengguna boleh menarik diri (<em>opt-out</em>) daripada iklan diperibadikan dengan melawat <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Tetapan Iklan Google (Google Ads Settings)</a> atau <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>.',
      'उपयोगकर्ता <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> या <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a> पर जाकर वैयक्तिकृत विज्ञापनों से <em>opt-out</em> कर सकते हैं।',
      'Maaaring mag-<em>opt-out</em> ang mga user sa personalized na ad sa <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> o sa <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>.',
      'Người dùng có thể <em>từ chối (opt-out)</em> quảng cáo cá nhân hóa tại <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Cài đặt Quảng cáo Google</a> hoặc <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">aboutads.info</a>.'
    ],
    [
      'Kami menerapkan validasi otorisasi berbasis token Firebase di setiap endpoint API backend, pemisahan aturan keamanan basis data (<em>Firestore Rules</em> & kontrol akses PostgreSQL), serta pencatatan transaksi bersifat <em>append-only</em> sehingga riwayat ekonomi tidak dapat diubah sepihak.',
      'We enforce Firebase token authorization on every backend API endpoint, database security rule separation (<em>Firestore Rules</em> & PostgreSQL access controls), and <em>append-only</em> transaction logging so economic history cannot be altered unilaterally.',
      'Kami melaksanakan pengesahan token Firebase di setiap titik akhir API pelayan, pengasingan peraturan pangkalan data (<em>Firestore Rules</em> & kawalan akses PostgreSQL), serta log transaksi <em>append-only</em> supaya sejarah ekonomi tidak dapat diubah.',
      'हम प्रत्येक बैकएंड API एंडपॉइंट पर Firebase टोकन प्राधिकरण, डेटाबेस सुरक्षा नियम (<em>Firestore Rules</em> और PostgreSQL नियंत्रण) तथा <em>append-only</em> लेनदेन लॉगिंग लागू करते हैं।',
      'Nagpapatupad kami ng Firebase token authorization sa bawat backend API, <em>Firestore Rules</em> at PostgreSQL access control, at <em>append-only</em> ledger logging.',
      'Chúng tôi áp dụng xác thực token Firebase trên mọi API máy chủ, tách biệt quy tắc bảo mật dữ liệu (<em>Firestore Rules</em> & kiểm soát truy cập PostgreSQL) và ghi nhận giao dịch <em>chỉ ghi thêm</em> để lịch sử kinh tế không thể bị sửa đổi đơn phương.'
    ],
    // terms-of-service.html prose & list blocks with inline tags
    [
      'Dengan membuat akun atau mengakses layanan di <strong>EsportBos.com</strong> yang diproduksi oleh <strong>Solok Studio</strong>, Anda terikat oleh seluruh Syarat & Ketentuan ini serta <a href="privacy.html">Privacy Policy</a> kami. Anda bertanggung jawab penuh menjaga kerahasiaan kredensial akun dan seluruh aktivitas yang terjadi di dalamnya.',
      'By creating an account or accessing services on <strong>EsportBos.com</strong> produced by <strong>Solok Studio</strong>, you are bound by all of these Terms of Service and our <a href="privacy.html">Privacy Policy</a>. You are solely responsible for safeguarding your account credentials and all activities under your account.',
      'Dengan mencipta akaun atau mengakses perkhidmatan di <strong>EsportBos.com</strong> oleh <strong>Solok Studio</strong>, anda terikat dengan semua Syarat Perkhidmatan ini dan <a href="privacy.html">Dasar Privasi</a> kami. Anda bertanggungjawab sepenuhnya menjaga kerahsiaan akaun.',
      '<strong>Solok Studio</strong> द्वारा निर्मित <strong>EsportBos.com</strong> पर खाता बनाकर या सेवाओं का उपयोग करके, आप इन सभी सेवा शर्तों और हमारी <a href="privacy.html">गोपनीयता नीति</a> से बंधे हैं।',
      'Sa paggawa ng account o pag-access sa <strong>EsportBos.com</strong> na ginawa ng <strong>Solok Studio</strong>, sumasang-ayon ka sa Mga Tuntuning ito at sa aming <a href="privacy.html">Patakaran sa Privacy</a>.',
      'Khi tạo tài khoản hoặc truy cập dịch vụ tại <strong>EsportBos.com</strong> do <strong>Solok Studio</strong> sản xuất, bạn chịu ràng buộc bởi toàn bộ Điều khoản Dịch vụ này và <a href="privacy.html">Chính sách Bảo mật</a> của chúng tôi.'
    ],
    [
      'EsportBos menggunakan waktu server resmi <strong>Europe/London</strong> (reset harian pada pukul <code>00:00</code> London) sebagai satu-satunya acuan waktu untuk seluruh perhitungan energi, jadwal makan, latihan, dan pertandingan—bukan jam perangkat lokal pemain.',
      'EsportBos uses official <strong>Europe/London</strong> server time (daily reset at <code>00:00</code> London) as the sole time reference for all energy calculations, meal schedules, training, and matches—never the player’s local device clock.',
      'EsportBos menggunakan masa pelayan rasmi <strong>Europe/London</strong> (tetapan semula harian pada <code>00:00</code> London) sebagai satu-satunya rujukan masa bagi pengiraan tenaga, jadual makan, latihan, dan perlawanan.',
      'EsportBos ऊर्जा गणना, भोजन समय, प्रशिक्षण और मैचों के लिए एकमात्र समय संदर्भ के रूप में आधिकारिक <strong>Europe/London</strong> सर्वर समय (दैनिक रीसेट <code>00:00</code> लंदन) का उपयोग करता है।',
      'Gumagamit ang EsportBos ng opisyal na oras ng server sa <strong>Europe/London</strong> (araw-araw na reset sa <code>00:00</code> London) para sa lahat ng pagkalkula ng laro.',
      'EsportBos sử dụng giờ máy chủ chính thức <strong>Europe/London</strong> (đặt lại hằng ngày lúc <code>00:00</code> London) làm mốc thời gian duy nhất cho năng lượng, lịch ăn, tập luyện và thi đấu.'
    ],
    [
      '<strong>Batas Aktivitas Harian:</strong> Setiap akun dibatasi maksimal <strong>1 kali Pertandingan (Match)</strong> per hari dan <strong>1 kali Sesi Latihan</strong> per hari.',
      '<strong>Daily Activity Limits:</strong> Each account is limited to a maximum of <strong>1 Match</strong> per day and <strong>1 Training Session</strong> per day.',
      '<strong>Had Aktiviti Harian:</strong> Setiap akaun dihadkan kepada maksimum <strong>1 Perlawanan (Match)</strong> sehari dan <strong>1 Sesi Latihan</strong> sehari.',
      '<strong>दैनिक गतिविधि सीमा:</strong> प्रत्येक खाता प्रति दिन अधिकतम <strong>1 मैच</strong> और <strong>1 प्रशिक्षण सत्र</strong> तक सीमित है।',
      '<strong>Limitasyon sa Araw-araw na Aktibidad:</strong> Limitado ang bawat account sa pinakamataas na <strong>1 Laban</strong> at <strong>1 Sesyon ng Pagsasanay</strong> bawat araw.',
      '<strong>Giới hạn Hoạt động Hằng ngày:</strong> Mỗi tài khoản chỉ được tham gia tối đa <strong>1 Trận đấu</strong> và <strong>1 Buổi Luyện tập</strong> mỗi ngày.'
    ],
    [
      '<strong>Sistem Energi & Stamina:</strong> Energi maksimum klub adalah <strong>100</strong>. Energi berkurang pasif sebesar <strong>2% setiap jam</strong> dan setiap pertandingan menghabiskan 10%–20% energi. Pemain dapat membeli item pemulih maupun buff penahan drain (Softdrink 6 jam / Item Berat 12 jam) di <em>Shop Konsumsi</em> menggunakan Currency.',
      '<strong>Energy & Stamina System:</strong> Maximum club energy is <strong>100</strong>. Energy passively drains <strong>2% per hour</strong> and each match consumes 10%–20% energy. Players can purchase recovery items or drain-blocking buffs (Softdrink 6h / Heavy Item 12h) in the <em>Consumables Shop</em> using Currency.',
      '<strong>Sistem Tenaga & Stamina:</strong> Tenaga maksimum kelab ialah <strong>100</strong>. Tenaga berkurang secara pasif sebanyak <strong>2% setiap jam</strong> dan setiap perlawanan memerlukan 10%–20% tenaga. Item pemulih serta buff (Softdrink 6j / Item Berat 12j) boleh dibeli di <em>Kedai Penggunaan</em> menggunakan Currency.',
      '<strong>ऊर्जा और स्टैमिना प्रणाली:</strong> अधिकतम क्लब ऊर्जा <strong>100</strong> है। ऊर्जा प्रति घंटे <strong>2% कम</strong> होती है और प्रत्येक मैच में 10%–20% ऊर्जा लगती है। खिलाड़ी <em>कंज्यूमेबल्स शॉप</em> से रिकवरी आइटम और बफ़ खरीद सकते हैं।',
      '<strong>Sistema ng Enerhiya:</strong> Ang pinakamataas na enerhiya ay <strong>100</strong>, nababawasan nang <strong>2% bawat oras</strong>, at gumagamit ng 10%–20% sa bawat laban. Makakabili ng pampabalik ng enerhiya sa <em>Tindahan ng Konsumo</em>.',
      '<strong>Hệ thống Năng lượng & Thể lực:</strong> Năng lượng tối đa là <strong>100</strong>, tự giảm <strong>2% mỗi giờ</strong> và mỗi trận tiêu tốn 10%–20% năng lượng. Người chơi có thể mua vật phẩm hồi phục hoặc buff chặn tụt năng lượng tại <em>Cửa hàng Tiêu hao</em> bằng Currency.'
    ],
    [
      '<strong>Jadwal Makan Wajib:</strong> Klub memiliki 4 jadwal makan harian pada jam server <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), dan <code>18:00</code> (Dinner). Melewatkan jadwal makan akan menurunkan energi dan skill pemain secara otomatis.',
      '<strong>Mandatory Meal Schedule:</strong> Clubs have 4 daily meal windows at server times <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), and <code>18:00</code> (Dinner). Missing a meal automatically reduces player energy and skill.',
      '<strong>Jadual Makan Wajib:</strong> Kelab mempunyai 4 jadual makan harian pada masa pelayan <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), dan <code>18:00</code> (Dinner). Terlepas waktu makan akan mengurangkan tenaga dan kemahiran pemain secara automatik.',
      '<strong>अनिवार्य भोजन समय:</strong> सर्वर समय <code>00:00</code> (स्नैक), <code>06:00</code> (ब्रेकफास्ट), <code>12:00</code> (लंच) और <code>18:00</code> (डिनर) पर 4 दैनिक भोजन निर्धारित हैं। भोजन चूकने पर ऊर्जा और कौशल स्वचालित रूप से कम हो जाते हैं।',
      '<strong>Kinakailangang Iskedyul ng Pagkain:</strong> May 4 na oras ng pagkain bawat araw sa <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), at <code>18:00</code> (Dinner). Ang pagliban ay magbabawas ng enerhiya at skill.',
      '<strong>Lịch Ăn Bắt buộc:</strong> CLB có 4 khung giờ ăn hằng ngày theo giờ máy chủ lúc <code>00:00</code> (Snack), <code>06:00</code> (Bữa sáng), <code>12:00</code> (Bữa trưa) và <code>18:00</code> (Bữa tối). Bỏ bữa sẽ tự động giảm năng lượng và kỹ năng tuyển thủ.'
    ],
    [
      '<strong>Latihan & Degradasi Skill:</strong> Menyelesaikan sesi latihan harian memberikan peningkatan skill (+1). Sebaliknya, melewatkan latihan harian menyebabkan penurunan skill (-1) setiap hari.',
      '<strong>Training & Skill Decay:</strong> Completing a daily training session increases skill (+1). Conversely, skipping daily training causes skill decay (-1) each day.',
      '<strong>Latihan & Penurunan Kemahiran:</strong> Melengkapkan sesi latihan harian memberikan peningkatan kemahiran (+1). Sebaliknya, mengabaikan latihan harian menyebabkan penurunan kemahiran (-1) setiap hari.',
      '<strong>प्रशिक्षण और कौशल क्षय:</strong> दैनिक प्रशिक्षण पूरा करने से कौशल (+1) बढ़ता है। इसके विपरीत, दैनिक प्रशिक्षण छोड़ने से प्रति दिन कौशल (-1) घटता है।',
      '<strong>Pagsasanay at Pagbaba ng Skill:</strong> Ang pagkumpleto ng araw-araw na pagsasanay ay nagbibigay ng +1 skill; ang pagliban ay nagdudulot ng -1 skill bawat araw.',
      '<strong>Tập luyện & Suy giảm Kỹ năng:</strong> Hoàn thành buổi tập hằng ngày tăng +1 kỹ năng; ngược lại, bỏ tập sẽ làm giảm -1 kỹ năng mỗi ngày.'
    ],
    [
      '<strong>Kunci Taktik Sebelum Match:</strong> Jadwal pertandingan utama ditetapkan pukul <code>20:00</code> waktu server. Tepat <strong>1 jam sebelum match dimulai (19:00 server)</strong>, formasi dan taktik tim dikunci oleh sistem dan tidak dapat diubah hingga match selesai.',
      '<strong>Pre-Match Tactics Lock:</strong> The main daily match is scheduled for <code>20:00</code> server time. Exactly <strong>1 hour before kickoff (19:00 server)</strong>, team formation and tactics are locked by the system until the match finishes.',
      '<strong>Penguncian Taktik Sebelum Perlawanan:</strong> Perlawanan utama ditetapkan pada jam <code>20:00</code> masa pelayan. Tepat <strong>1 jam sebelum bermula (19:00 pelayan)</strong>, formasi dan taktik dikunci sistem sehingga tamat.',
      '<strong>मैच से पहले रणनीति लॉक:</strong> मुख्य मैच <code>20:00</code> सर्वर समय पर निर्धारित है। ठीक <strong>1 घंटे पहले (19:00 सर्वर)</strong>, मैच समाप्त होने तक फ़ॉर्मेशन और रणनीति लॉक हो जाती हैं।',
      '<strong>Lock ng Taktika Bago ang Laban:</strong> Nakatakda ang pangunahing laban sa <code>20:00</code> oras ng server. Eksaktong <strong>1 oras bago magsimula (19:00 server)</strong>, naka-lock ang pormasyon at taktika hanggang matapos ang laban.',
      '<strong>Khóa Chiến thuật Trước Trận:</strong> Trận đấu chính diễn ra lúc <code>20:00</code> giờ máy chủ. Đúng <strong>1 giờ trước khi đấu (19:00 giờ máy chủ)</strong>, đội hình và chiến thuật sẽ bị hệ thống khóa cho tới khi trận đấu kết thúc.'
    ],
    [
      'Integritas kompetisi dan kesehatan ekonomi EsportBos bergantung pada permainan yang adil (<em>fair play</em>). Setiap pengguna <strong>dilarang keras</strong> melakukan hal-hal berikut:',
      'Competition integrity and the health of EsportBos’s economy rely on <em>fair play</em>. Every user is <strong>strictly prohibited</strong> from the following actions:',
      'Integriti pertandingan dan kesihatan ekonomi EsportBos bergantung kepada permainan adil (<em>fair play</em>). Setiap pengguna <strong>dilarang keras</strong> melakukan perkara berikut:',
      'प्रतियोगिता की अखंडता और EsportBos की अर्थव्यवस्था <em>fair play</em> पर निर्भर करती है। प्रत्येक उपयोगकर्ता के लिए निम्नलिखित कार्य <strong>सख्त वर्जित</strong> हैं:',
      'Ang integridad ng kumpetisyon sa EsportBos ay nakasalalay sa patas na laro (<em>fair play</em>). Mahigpit na ipinagbabawal sa bawat user ang mga sumusunod:',
      'Tính minh bạch giải đấu và sự ổn định kinh tế EsportBos dựa trên tinh thần <em>chơi công bằng (fair play)</em>. Mọi người dùng bị <strong>nghiêm cấm</strong> thực hiện các hành vi sau:'
    ],
    [
      '<strong>Multi-Akun (Cloning / Farming):</strong> Satu individu hanya diperbolehkan memiliki dan mengoperasikan <strong>satu akun utama</strong>. Membuat banyak akun untuk mengumpulkan Currency, memanipulasi referral, atau mentransfer aset antar-akun sendiri merupakan pelanggaran berat.',
      '<strong>Multi-Accounting (Cloning / Farming):</strong> Each individual is allowed to own and operate only <strong>one primary account</strong>. Creating multiple accounts to farm Currency, manipulate referrals, or transfer assets between self-owned accounts is a severe violation.',
      '<strong>Pelbagai Akaun (Pengklonan / Farming):</strong> Setiap individu hanya dibenarkan memiliki <strong>satu akaun utama</strong>. Mencipta banyak akaun untuk mengumpul Currency atau memanipulasi rujukan ialah kesalahan berat.',
      '<strong>मल्टी-अकाउंटिंग (क्लोनिंग / फ़ार्मिंग):</strong> प्रत्येक व्यक्ति को केवल <strong>एक मुख्य खाता</strong> संचालित करने की अनुमति है। करेंसी फ़ार्मिंग या रेफ़रल हेरफेर के लिए कई खाते बनाना गंभीर उल्लंघन है।',
      '<strong>Maraming Account (Cloning / Farming):</strong> Isang <strong>pangunahing account lamang</strong> ang pinapayagan sa bawat tao. Ang paggawa ng maraming account upang manipulahin ang laro ay mabigat na paglabag.',
      '<strong>Đa Tài khoản (Cày thuê / Clone):</strong> Mỗi cá nhân chỉ được phép sở hữu và vận hành <strong>một tài khoản chính</strong>. Tạo nhiều tài khoản để cày Currency, thao túng giới thiệu hoặc tự chuyển tài sản là vi phạm nghiêm trọng.'
    ],
    [
      '<strong>Penggunaan Bot & Otomatisasi:</strong> Dilarang menggunakan skrip otomatis, <em>auto-clicker</em>, emulator termodifikasi, atau permintaan API tidak resmi untuk menjalankan pertandingan, latihan, pembelian market, maupun memintas gerbang iklan.',
      '<strong>Bots & Automation:</strong> Automated scripts, <em>auto-clickers</em>, modified emulators, or unofficial API calls to run matches, training, market purchases, or bypass ad gates are strictly forbidden.',
      '<strong>Penggunaan Bot & Automasi:</strong> Dilarang menggunakan skrip automatik, <em>auto-clicker</em>, emulator diubah suai, atau panggilan API tidak rasmi untuk memintas gerbang iklan atau menjalankan aktiviti permainan.',
      '<strong>बॉट्स और स्वचालन:</strong> मैच, प्रशिक्षण, मार्केट खरीदारी चलाने या विज्ञापन गेट बायपास करने के लिए स्वचालित स्क्रिप्ट, <em>auto-clicker</em> या अनौपचारिक API कॉल का उपयोग प्रतिबंधित है।',
      '<strong>Mga Bot at Automation:</strong> Ipinagbabawal ang mga automated script, <em>auto-clicker</em>, binagong emulator, o hindi opisyal na API request upang laktawan ang mga ad gate.',
      '<strong>Dùng Bot & Tự động hóa:</strong> Nghiêm cấm sử dụng mã tự động, <em>auto-clicker</em>, trình giả lập chỉnh sửa hoặc gọi API trái phép để thi đấu, tập luyện, mua bán hay vượt cổng quảng cáo.'
    ],
    [
      '<strong>Eksploitasi Celah Sistem & Manipulasi Waktu:</strong> Dilarang memanipulasi payload transaksi, memodifikasi parameter klien, atau melakukan <em>spam request</em> terhadap server.',
      '<strong>System Exploits & Time Manipulation:</strong> Manipulating transaction payloads, modifying client parameters, or sending <em>spam requests</em> to servers is prohibited.',
      '<strong>Eksploitasi Sistem & Manipulasi Masa:</strong> Dilarang memanipulasi muatan transaksi, mengubah suai parameter klien, atau melakukan <em>spam request</em> ke pelayan.',
      '<strong>सिस्टम शोषण और समय हेरफेर:</strong> लेनदेन पेलोड में हेरफेर करना, क्लाइंट पैरामीटर बदलना या सर्वर पर <em>spam request</em> भेजना वर्जित है।',
      '<strong>Pag-abuso sa Sistema:</strong> Ipinagbabawal ang pagmanipula ng transaction payload, pagbabago ng client parameters, o pagpapadala ng <em>spam request</em> sa server.',
      '<strong>Khai thác Lỗ hổng & Gian lận Thời gian:</strong> Nghiêm cấm can thiệp dữ liệu giao dịch, sửa tham số máy khách hoặc gửi <em>yêu cầu spam</em> lên máy chủ.'
    ],
    [
      '<strong>Sanksi Pelanggaran:</strong> Sistem anti-abuse server secara otomatis mencatat anomali IP, perangkat, serta interval permintaan. Akun yang terindikasi melakukan kecurangan, bot, atau aktivitas mencurigakan akan dikenai penahanan penarikan (<em>withdraw hold</em>), pembatalan hadiah, hingga pemblokiran permanen tanpa kompensasi.',
      '<strong>Penalties:</strong> The server anti-abuse system automatically logs IP anomalies, devices, and request intervals. Accounts flagged for cheating, bots, or suspicious activity are subject to a <em>withdraw hold</em>, prize forfeiture, or permanent ban without compensation.',
      '<strong>Penalti Pelanggaran:</strong> Sistem anti-penyalahgunaan pelayan merekod anomali IP, peranti, dan selang permintaan secara automatik. Akaun yang disyaki menipu atau menggunakan bot akan dikenakan sekatan pengeluaran (<em>withdraw hold</em>) atau penggantungan kekal.',
      '<strong>दंड:</strong> सर्वर की एंटी-एब्यूज़ प्रणाली स्वचालित रूप से IP विसंगतियों और डिवाइस लॉग दर्ज करती है। धोखाधड़ी या बॉट पाए जाने पर खाते पर <em>withdraw hold</em> या स्थायी प्रतिबंध लगाया जाएगा।',
      '<strong>Parusa sa Paglabag:</strong> Awtomatikong itinatala ng anti-abuse system ang mga anomalya sa IP at device. Ang mga lumabag ay papatawan ng <em>withdraw hold</em> o permanenteng pagbabawal.',
      '<strong>Xử phạt Vi phạm:</strong> Hệ thống chống gian lận tự động ghi nhận bất thường về IP, thiết bị và tần suất yêu cầu. Tài khoản gian lận hoặc dùng bot sẽ bị tạm giữ rút tiền (<em>withdraw hold</em>), hủy thưởng hoặc khóa vĩnh viễn không hoàn tiền.'
    ],
    [
      'EsportBos mengoperasikan ekonomi tiga mata uang virtual: <strong>Currency</strong> (didapat dari match & aktivitas harian, 1.000 Currency/match), <strong>Gold</strong> (komoditas menengah & transaksi transfer/lelang), dan <strong>Diamond</strong> (unit nilai tertinggi yang digunakan untuk layanan premium maupun pengajuan penarikan).',
      'EsportBos operates a three-currency virtual economy: <strong>Currency</strong> (earned from matches & daily activity, 1,000 Currency/match), <strong>Gold</strong> (mid-tier commodity for transfers/auctions), and <strong>Diamond</strong> (highest value unit used for premium features and withdrawal requests).',
      'EsportBos mengendalikan ekonomi tiga mata wang maya: <strong>Currency</strong> (diperoleh daripada perlawanan & aktiviti harian, 1,000 Currency/perlawanan), <strong>Gold</strong> (komoditi pertengahan untuk pemindahan/lelongan), dan <strong>Diamond</strong> (unit nilai tertinggi).',
      'EsportBos तीन-मुद्रा वर्चुअल अर्थव्यवस्था संचालित करता है: <strong>Currency</strong> (मैच और दैनिक गतिविधि से), <strong>Gold</strong> (ट्रांसफर/नीलामी के लिए), और <strong>Diamond</strong> (प्रीमियम सेवाओं व निकासी के लिए)।',
      'Nagpapatakbo ang EsportBos ng tatlong virtual na salapi: <strong>Currency</strong> (mula sa mga laban), <strong>Gold</strong> (para sa transfer/subasta), at <strong>Diamond</strong> (pinakamataas na yunit para sa premium at withdraw).',
      'EsportBos vận hành nền kinh tế ba loại tiền ảo: <strong>Currency</strong> (nhận từ trận đấu & hoạt động hằng ngày, 1.000 Currency/trận), <strong>Gold</strong> (giao dịch chuyển nhượng/đấu giá) và <strong>Diamond</strong> (đơn vị giá trị cao nhất dùng cho dịch vụ cao cấp và rút tiền).'
    ],
    [
      'Berbasis antrean dan verifikasi manual Admin (tidak ada <em>instant withdraw</em> otomatis)',
      'Queue-based with manual Admin verification (no automated <em>instant withdraw</em>)',
      'Berasaskan giliran dan pengesahan manual Pentadbir (tiada <em>instant withdraw</em> automatik)',
      'कतार-आधारित और मैन्युअल एडमिन सत्यापन (कोई स्वचालित <em>instant withdraw</em> नहीं)',
      'Batay sa pila at manual na pagberipika ng Admin (walang awtomatikong <em>instant withdraw</em>)',
      'Theo hàng đợi và Admin xác minh thủ công (không có <em>rút tiền tức thì</em> tự động)'
    ],
    [
      '<strong>Ketentuan Top-Up Resmi:</strong> Pembelian paket Diamond melalui metode resmi (QRIS DANA Bisnis atas nama Solok Studio maupun Crypto USDT jaringan Solana SPL) diproses melalui unggah bukti referensi/TXID dan konfirmasi admin. Pembeli wajib memastikan kesesuaian jaringan dan nominal transfer sebelum mengirim bukti transaksi.',
      '<strong>Official Top-Up Terms:</strong> Diamond package purchases via official methods (QRIS DANA Business under Solok Studio or Crypto USDT on Solana SPL network) are processed by uploading reference/TXID proof and admin confirmation. Buyers must ensure network and transfer amount accuracy before submitting proof.',
      '<strong>Syarat Tambah Nilai Rasmi:</strong> Pembelian pakej Diamond melalui kaedah rasmi (QRIS DANA Perniagaan atas nama Solok Studio atau Kripto USDT rangkaian Solana SPL) diproses melalui muat naik bukti rujukan/TXID dan pengesahan pentadbir.',
      '<strong>आधिकारिक टॉप-अप शर्तें:</strong> आधिकारिक विधियों (QRIS DANA बिज़नेस या सोलाना SPL पर USDT) के माध्यम से डायमंड पैकेज खरीदारी TXID/रसीद अपलोड और एडमिन पुष्टि से संसाधित होती है।',
      '<strong>Opisyal na Tuntunin sa Top-Up:</strong> Ang pagbili ng Diamond sa QRIS DANA Business o Crypto USDT (Solana SPL) ay pinoproseso sa pag-upload ng patunay/TXID at pag-apruba ng Admin.',
      '<strong>Quy định Nạp tiền Chính thức:</strong> Mua gói Diamond qua phương thức chính thức (QRIS DANA mang tên Solok Studio hoặc Crypto USDT mạng Solana SPL) được xử lý qua việc tải mã tham chiếu/TXID và Admin xác nhận.'
    ],
    [
      '<strong>Komisi Referral:</strong> Pengundang memperoleh komisi sebesar <strong>5%</strong> dari pendapatan match terverifikasi milik anggota referral, dengan batas maksimal hingga <strong>100 pertandingan</strong> per referral.',
      '<strong>Referral Commission:</strong> Inviters earn <strong>5%</strong> commission from verified match rewards earned by referred members, capped at up to <strong>100 matches</strong> per referral.',
      '<strong>Komisen Rujukan:</strong> Penjemput memperoleh komisen sebanyak <strong>5%</strong> daripada pendapatan perlawanan ahli rujukan yang disahkan, terhad sehingga <strong>100 perlawanan</strong> bagi setiap rujukan.',
      '<strong>रेफ़रल कमीशन:</strong> आमंत्रित करने वाले को रेफ़र किए गए सदस्य की सत्यापित मैच आय से <strong>5%</strong> कमीशन मिलता है, अधिकतम <strong>100 मैच</strong> प्रति रेफ़रल।',
      '<strong>Komisyon sa Referral:</strong> Kumikita ng <strong>5%</strong> komisyon ang nag-imbita mula sa mga laban ng referral, hanggang <strong>100 laban</strong> bawat referral.',
      '<strong>Hoa hồng Giới thiệu:</strong> Người mời nhận <strong>5%</strong> hoa hồng từ phần thưởng trận đấu hợp lệ của thành viên được giới thiệu, tối đa <strong>100 trận</strong> mỗi người.'
    ],
    [
      '<strong>Masa Bakti & Perpanjangan:</strong> Masa bakti awal referral berlangsung selama <strong>90 hari</strong> dan dapat diperpanjang menggunakan Gold melalui fitur penguncian (<em>lock</em>) sebelum masa bakti berakhir.',
      '<strong>Tenure & Renewal:</strong> Initial referral tenure lasts <strong>90 days</strong> and can be extended with Gold using the <em>lock</em> feature before tenure expires.',
      '<strong>Tempoh Perkhidmatan & Lanjutan:</strong> Tempoh awal rujukan berlangsung selama <strong>90 hari</strong> dan boleh dilanjutkan menggunakan Gold melalui ciri kunci (<em>lock</em>) sebelum tamat.',
      '<strong>कार्यकाल और नवीनीकरण:</strong> प्रारंभिक रेफ़रल अवधि <strong>90 दिन</strong> की होती है और समाप्ति से पहले गोल्ड से <em>lock</em> द्वारा बढ़ाई जा सकती है।',
      '<strong>Termino at Pagpapahaba:</strong> Ang unang termino ng referral ay <strong>90 araw</strong> at maaaring pahabain gamit ang Gold bago mag-expire.',
      '<strong>Thời hạn & Gia hạn:</strong> Thời hạn ban đầu của người được giới thiệu là <strong>90 ngày</strong> và có thể gia hạn bằng Gold qua tính năng khóa (<em>lock</em>) trước khi hết hạn.'
    ],
    [
      '<strong>Lelang Referral (Gold Sink):</strong> Hak atas referral yang berstatus terbuka dapat dilelang di pasar lelang berdurasi 7 hari dengan minimal penawaran 20 Gold. Pemenang lelang menerima masa bakti referral baru selama 90 hari.',
      '<strong>Referral Auction (Gold Sink):</strong> Open/free referral rights may be auctioned in a 7-day auction market with a minimum bid of 20 Gold. The auction winner receives a new 90-day referral tenure.',
      '<strong>Lelongan Rujukan (Gold Sink):</strong> Hak rujukan berstatus terbuka boleh dilelong dalam pasaran lelongan 7 hari dengan bidaan minimum 20 Gold. Pemenang lelongan menerima tempoh 90 hari baharu.',
      '<strong>रेफ़रल नीलामी (गोल्ड सिंक):</strong> खुले रेफ़रल अधिकारों की 7-दिवसीय नीलामी में न्यूनतम 20 गोल्ड की बोली लगाई जा सकती है। विजेता को नया 90-दिन का कार्यकाल मिलता है।',
      '<strong>Subasta ng Referral (Gold Sink):</strong> Ang mga bukas na referral ay maaaring isubasta sa loob ng 7 araw na may minimum bid na 20 Gold para sa panibagong 90-araw na termino.',
      '<strong>Đấu giá Giới thiệu (Tiêu hao Gold):</strong> Quyền giới thiệu tự do được đấu giá trong 7 ngày với mức giá tối thiểu 20 Gold. Người thắng nhận thời hạn mới 90 ngày.'
    ],
    [
      'Apabila ditemukan indikasi kolusi hasil pertandingan (<em>match-fixing</em>), eksploitasi bug, atau multi-akun selama event berlangsung, penyelenggara berhak mendiskualifikasi peserta dan mengalihkan hadiah kepada peringkat sah berikutnya.',
      'If signs of match collusion (<em>match-fixing</em>), bug exploitation, or multi-accounting are found during an event, the organizer reserves the right to disqualify participants and reallocate prizes to the next eligible rank.',
      'Jika terdapat tanda pakatan perlawanan (<em>match-fixing</em>), eksploitasi pepijat, atau pelbagai akaun semasa acara, penganjur berhak membatalkan penyertaan peserta dan mengalihkan hadiah kepada kedudukan sah seterusnya.',
      'यदि किसी इवेंट के दौरान <em>match-fixing</em>, बग का शोषण या मल्टी-अकाउंटिंग के संकेत मिलते हैं, तो आयोजक प्रतिभागी को अयोग्य ठहराने का अधिकार रखता है।',
      'Kung may matuklasang <em>match-fixing</em>, pag-abuso sa bug, o maraming account, may karapatan ang tagapag-organisa na alisin ang kalahok at ilipat ang premyo.',
      'Nếu phát hiện dấu hiệu dàn xếp tỷ số (<em>match-fixing</em>), khai thác lỗi hoặc đa tài khoản trong sự kiện, ban tổ chức có quyền loại người chơi và chuyển giải thưởng cho thứ hạng hợp lệ kế tiếp.'
    ],
    [
      'EsportBos disediakan sebagaimana adanya (<em>as is</em>). Aset virtual di dalam game bukanlah instrumen investasi keuangan maupun janji imbal hasil tetap. Pertanyaan atau pengaduan sengketa dapat dikirimkan ke <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'EsportBos is provided on an <em>as is</em> basis. In-game virtual assets are not financial investment instruments or guarantees of fixed returns. Questions or dispute inquiries may be sent to <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'EsportBos disediakan seadanya (<em>as is</em>). Aset maya dalam permainan bukanlah instrumen pelaburan kewangan atau janji pulangan tetap. Pertanyaan atau aduan boleh dihantar ke <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'EsportBos <em>as is</em> आधार पर प्रदान किया गया है। इन-गेम वर्चुअल संपत्ति कोई वित्तीय निवेश नहीं है। प्रश्न या विवाद <a href="mailto:support@esportbos.com">support@esportbos.com</a> पर भेजे जा सकते हैं।',
      'Ang EsportBos ay ibinibigay nang <em>as is</em>. Ang mga virtual na asset sa laro ay hindi pamumuhunang pinansyal. Magpadala ng katanungan sa <a href="mailto:support@esportbos.com">support@esportbos.com</a>.',
      'EsportBos được cung cấp theo nguyên trạng (<em>as is</em>). Tài sản ảo trong game không phải công cụ đầu tư tài chính hay cam kết lợi nhuận. Mọi thắc mắc xin gửi về <a href="mailto:support@esportbos.com">support@esportbos.com</a>.'
    ],
    // privacy-policy.html line 99 & terms-of-service.html line 86
    [
      'Memproses verifikasi KYC, antrean penarikan (<em>withdraw</em>), dan konfirmasi top-up secara manual oleh tim admin resmi.',
      'Processing KYC verification, withdrawal queues (<em>withdraw</em>), and manual top-up confirmations by the official admin team.',
      'Memproses pengesahan KYC, giliran pengeluaran (<em>withdraw</em>), dan pengesahan tambah nilai manual oleh pasukan pentadbir rasmi.',
      'आधिकारिक एडमिन टीम द्वारा KYC सत्यापन, निकासी कतार (<em>withdraw</em>), और मैन्युअल टॉप-अप पुष्टि संसाधित करना।',
      'Pagpoproseso ng KYC verification, pila sa pag-withdraw (<em>withdraw</em>), at manual na kumpirmasyon ng top-up ng opisyal na admin team.',
      'Xử lý xác minh KYC, hàng đợi rút tiền (<em>withdraw</em>) và xác nhận nạp tiền thủ công bởi đội ngũ quản trị viên.'
    ],
    [
      '<strong>Jadwal Makan Wajib:</strong> Klub memiliki 4 jadwal makan harian pada jam server <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), dan <code>18:00</code> (Dinner). Melewatkan jadwal makan akan menurunkan energi dan skill pemain secara otomatis.',
      '<strong>Mandatory Meal Schedule:</strong> Clubs have 4 daily meal schedules at server times <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), and <code>18:00</code> (Dinner). Missing a meal automatically reduces player energy and skill.',
      '<strong>Jadual Makan Wajib:</strong> Kelab mempunyai 4 jadual makan harian pada masa pelayan <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), dan <code>18:00</code> (Dinner). Terlepas waktu makan akan mengurangkan tenaga dan kemahiran pemain secara automatik.',
      '<strong>अनिवार्य भोजन समय:</strong> क्लबों के पास सर्वर समय <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), और <code>18:00</code> (Dinner) पर 4 दैनिक भोजन समय होते हैं। भोजन छूटने पर खिलाड़ी की ऊर्जा और कौशल अपने आप कम हो जाते हैं।',
      '<strong>Wajib na Iskedyul ng Pagkain:</strong> May 4 na araw-araw na pagkain ang club sa oras ng server <code>00:00</code> (Snack), <code>06:00</code> (Breakfast), <code>12:00</code> (Lunch), at <code>18:00</code> (Dinner). Ang pagliban ay awtomatikong magbabawas ng enerhiya at skill.',
      '<strong>Lịch Ăn Bắt buộc:</strong> Câu lạc bộ có 4 khung giờ ăn hằng ngày theo giờ máy chủ <code>00:00</code> (Ăn nhẹ), <code>06:00</code> (Ăn sáng), <code>12:00</code> (Ăn trưa) và <code>18:00</code> (Ăn tối). Bỏ bữa sẽ tự động giảm năng lượng và kỹ năng tuyển thủ.'
    ],
    [
      'Saya menyetujui <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> dan <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>',
      'I agree to the <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> and <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>',
      'Saya bersetuju dengan <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> dan <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>',
      'मैं <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> और <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a> से सहमत हूँ',
      'Sumasang-ayon ako sa <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> at <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>',
      'Tôi đồng ý với <a href="https://esportbos.com/terms-of-service.html" target="_blank" rel="noopener noreferrer">Terms of Service</a> và <a href="https://esportbos.com/privacy-policy.html" target="_blank" rel="noopener noreferrer">Privacy Policy</a>'
    ]
  ];

  function normalizeHtmlKey(s) {
    return normalizeWs(
      String(s || '')
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&rsquo;/g, "'")
        .replace(/&lsquo;/g, "'")
    );
  }

  // Build bidirectional lookup maps (index ID & EN first, then remaining languages as fallback)
  var TEXT_MAP = Object.create(null);
  RAW_TEXT_ROWS.forEach(function (row) {
    for (var i = 0; i < 2; i++) {
      var key = String(row[i] || '').trim();
      if (key && !TEXT_MAP[key]) TEXT_MAP[key] = row;
    }
  });
  RAW_TEXT_ROWS.forEach(function (row) {
    for (var i = 2; i < row.length; i++) {
      var key = String(row[i] || '').trim();
      if (key && !TEXT_MAP[key]) TEXT_MAP[key] = row;
    }
  });

  var HTML_MAP = Object.create(null);
  RAW_HTML_ROWS.forEach(function (row) {
    for (var i = 0; i < 2; i++) {
      var key = normalizeHtmlKey(row[i]);
      if (key && !HTML_MAP[key]) HTML_MAP[key] = row;
    }
  });
  RAW_HTML_ROWS.forEach(function (row) {
    for (var i = 2; i < row.length; i++) {
      var key = normalizeHtmlKey(row[i]);
      if (key && !HTML_MAP[key]) HTML_MAP[key] = row;
    }
  });

  // Template blocks that hold live child [id] elements (keeps DOM nodes & IDs alive)
  var TEMPLATE_SPECS = [
    {
      matchId: 'selectedPackageSummary',
      parentSelector: 'p',
      build: function (lang, slots) {
        var lbl = {
          id: 'Paket terpilih:',
          en: 'Selected package:',
          my: 'Pakej dipilih:',
          in: 'चयनित पैकेज:',
          ph: 'Napiling pakete:',
          vn: 'Gói đã chọn:'
        }[lang] || 'Selected package:';
        return [lbl + ' ', slots.selectedPackageSummary];
      }
    },
    {
      matchId: 'refInitialDaysLabel',
      parentSelector: 'p',
      build: function (lang, slots) {
        if (lang === 'en') {
          return [
            'Every new downline is automatically bound for ', slots.refInitialDaysLabel,
            '. You earn ', slots.refPercentLabel,
            ' commission from each downline match reward (up to ', slots.refMaxMatchLabel,
            ' per tenure). Extend tenure with Gold (', slots.refLockCostLabel, ' / ', slots.refLockDaysLabel,
            ') before expiry, otherwise FREE downlines enter the ', strongEl('Referral Auction'), '.'
          ];
        }
        if (lang === 'my') {
          return [
            'Setiap downline baharu terikat secara automatik selama ', slots.refInitialDaysLabel,
            '. Anda memperoleh komisen ', slots.refPercentLabel,
            ' daripada setiap ganjaran perlawanan downline (sehingga ', slots.refMaxMatchLabel,
            ' setiap tempoh). Lanjutkan tempoh dengan Gold (', slots.refLockCostLabel, ' / ', slots.refLockDaysLabel,
            ') sebelum tamat, atau downline FREE akan masuk ke ', strongEl('Lelongan Rujukan'), '.'
          ];
        }
        if (lang === 'in') {
          return [
            'प्रत्येक नया डाउनलाइन स्वचालित रूप से ', slots.refInitialDaysLabel,
            ' के लिए बद्ध होता है। आप प्रत्येक डाउनलाइन मैच पुरस्कार से ', slots.refPercentLabel,
            ' कमीशन कमाते हैं (अधिकतम ', slots.refMaxMatchLabel,
            ' प्रति कार्यकाल)। समाप्ति से पहले गोल्ड (', slots.refLockCostLabel, ' / ', slots.refLockDaysLabel,
            ') से अवधि बढ़ाएं, अन्यथा मुफ़्त डाउनलाइन ', strongEl('रेफ़रल नीलामी'), ' में प्रवेश करेंगे।'
          ];
        }
        if (lang === 'ph') {
          return [
            'Bawat bagong downline ay awtomatikong nakatali sa loob ng ', slots.refInitialDaysLabel,
            '. Makakakuha ka ng ', slots.refPercentLabel,
            ' komisyon mula sa bawat premyo ng laban ng downline (hanggang ', slots.refMaxMatchLabel,
            ' bawat termino). Pahabain gamit ang Gold (', slots.refLockCostLabel, ' / ', slots.refLockDaysLabel,
            ') bago mag-expire, kung hindi ay papasok sa ', strongEl('Subasta ng Referral'), '.'
          ];
        }
        if (lang === 'vn') {
          return [
            'Mỗi tuyến dưới mới tự động gắn kết trong ', slots.refInitialDaysLabel,
            '. Bạn nhận hoa hồng ', slots.refPercentLabel,
            ' từ mỗi phần thưởng trận đấu của tuyến dưới (tối đa ', slots.refMaxMatchLabel,
            ' mỗi kỳ hạn). Gia hạn bằng Gold (', slots.refLockCostLabel, ' / ', slots.refLockDaysLabel,
            ') trước khi hết hạn, nếu không tuyến dưới TỰ DO sẽ vào ', strongEl('Đấu giá Giới thiệu'), '.'
          ];
        }
        return null;
      }
    },
    {
      matchId: 'aucInitialDays',
      parentSelector: 'p',
      build: function (lang, slots) {
        if (lang === 'en') {
          return [
            'Downlines whose tenure expires (', slots.aucInitialDays,
            ') without renewal by their upline automatically become ', strongEl('FREE'),
            ' and enter this auction for ', slots.aucDurationDays,
            '. The auction winner earns ', slots.aucCommissionPct,
            ' commission rights for the next ', slots.aucWinTenureDays,
            '! All Gold bids are recorded on the Ledger as ', strongEl('SINK'), '.'
          ];
        }
        if (lang === 'my') {
          return [
            'Downline yang tempohnya tamat (', slots.aucInitialDays,
            ') tanpa dilanjutkan oleh upline menjadi ', strongEl('FREE'),
            ' secara automatik dan masuk ke lelongan ini selama ', slots.aucDurationDays,
            '. Pemenang lelongan meraih hak komisen ', slots.aucCommissionPct,
            ' untuk ', slots.aucWinTenureDays,
            ' akan datang! Semua bidaan Gold direkodkan di Lejar sebagai ', strongEl('SINK'), '.'
          ];
        }
        if (lang === 'in') {
          return [
            'जिन डाउनलाइन का कार्यकाल (', slots.aucInitialDays,
            ') अपलाइन द्वारा नवीनीकृत नहीं किया जाता, वे स्वचालित रूप से ', strongEl('FREE'),
            ' हो जाते हैं और ', slots.aucDurationDays,
            ' के लिए इस नीलामी में प्रवेश करते हैं। विजेता अगले ', slots.aucWinTenureDays,
            ' के लिए ', slots.aucCommissionPct,
            ' कमीशन अधिकार जीतता है! सभी गोल्ड बोलियाँ लेजर में ', strongEl('SINK'), ' के रूप में दर्ज की जाती हैं।'
          ];
        }
        if (lang === 'ph') {
          return [
            'Ang mga downline na nag-expire ang termino (', slots.aucInitialDays,
            ') nang hindi na-renew ng upline ay awtomatikong magiging ', strongEl('FREE'),
            ' at papasok sa subastang ito sa loob ng ', slots.aucDurationDays,
            '. Ang mananalo ay makakakuha ng ', slots.aucCommissionPct,
            ' karapatan sa komisyon sa susunod na ', slots.aucWinTenureDays,
            '! Lahat ng Gold bid ay nakatala sa Ledger bilang ', strongEl('SINK'), '.'
          ];
        }
        if (lang === 'vn') {
          return [
            'Tuyến dưới hết thời hạn (', slots.aucInitialDays,
            ') không được cấp trên gia hạn sẽ tự động trở thành ', strongEl('TỰ DO'),
            ' và vào phiên đấu giá trong ', slots.aucDurationDays,
            '. Người thắng đấu giá nhận quyền hoa hồng ', slots.aucCommissionPct,
            ' trong ', slots.aucWinTenureDays,
            ' tiếp theo! Mọi lượt đấu giá Gold được ghi vào Sổ cái là ', strongEl('TIÊU HAO'), '.'
          ];
        }
        return null;
      }
    }
  ];

  function strongEl(txt) {
    var el = document.createElement('strong');
    el.textContent = txt;
    return el;
  }

  // Regex rules for dynamic numbers, timers, counters, and rates
  function applyDynamicPatterns(core, lang) {
    var m;

    // 1. Pembaruan (N) / Updates (N)
    if ((m = core.match(/^(?:Pembaruan|Updates|Kemas Kini|अपडेट|Mga Update|Cập nhật)\s*\((\d+)\)$/i))) {
      var lblUpd = { id: 'Pembaruan', en: 'Updates', my: 'Kemas Kini', in: 'अपडेट', ph: 'Mga Update', vn: 'Cập nhật' }[lang];
      return lblUpd + ' (' + m[1] + ')';
    }

    // 2. Pesan (N) / Messages (N)
    if ((m = core.match(/^(?:Pesan|Messages|Mesej|संदेश|Mga Mensahe|Tin nhắn)\s*\((\d+)\)$/i))) {
      var lblMsg = { id: 'Pesan', en: 'Messages', my: 'Mesej', in: 'संदेश', ph: 'Mga Mensahe', vn: 'Tin nhắn' }[lang];
      return lblMsg + ' (' + m[1] + ')';
    }

    // 3. Popularitas Klub: X% / Popularitas: X%
    if ((m = core.match(/^(Popularitas Klub|Popularitas)\s*:\s*(.+)$/i))) {
      var isClubPop = m[1].toLowerCase().indexOf('klub') !== -1;
      var lblPop = isClubPop
        ? { id: 'Popularitas Klub', en: 'Club Popularity', my: 'Populariti Kelab', in: 'क्लब लोकप्रियता', ph: 'Popularidad ng Club', vn: 'Độ nổi tiếng CLB' }[lang]
        : { id: 'Popularitas', en: 'Popularity', my: 'Populariti', in: 'लोकप्रियता', ph: 'Popularidad', vn: 'Độ nổi tiếng' }[lang];
      return lblPop + ': ' + m[2];
    }

    // 4. Moral Tim: X% / Moral: X%
    if ((m = core.match(/^(Moral Tim|Moral)\s*:\s*(.+)$/i))) {
      var isTeamMor = m[1].toLowerCase().indexOf('tim') !== -1;
      var lblMor = isTeamMor
        ? { id: 'Moral Tim', en: 'Team Morale', my: 'Moral Pasukan', in: 'टीम मनोबल', ph: 'Moral ng Koponan', vn: 'Tinh thần Đội' }[lang]
        : { id: 'Moral', en: 'Morale', my: 'Moral', in: 'मनोबल', ph: 'Moral', vn: 'Tinh thần' }[lang];
      return lblMor + ': ' + m[2];
    }

    // 5. Reset: 00:00 London (...)
    if ((m = core.match(/^Reset:\s*00:00 London\s*\(([^)]+)\)$/i))) {
      var lblReset = {
        id: 'Reset: 00:00 London',
        en: 'Reset: 00:00 London',
        my: 'Tetapan semula: 00:00 London',
        in: 'रीसेट: 00:00 लंदन',
        ph: 'Reset: 00:00 London',
        vn: 'Đặt lại: 00:00 London'
      }[lang];
      return lblReset + ' (' + m[1] + ')';
    }

    // 6. Musim X / Hari Y
    if ((m = core.match(/^Musim\s+(\d+)\s*\/\s*Hari\s+(\d+)$/i))) {
      var lblSeasonDay = {
        id: 'Musim ' + m[1] + ' / Hari ' + m[2],
        en: 'Season ' + m[1] + ' / Day ' + m[2],
        my: 'Musim ' + m[1] + ' / Hari ' + m[2],
        in: 'सीज़न ' + m[1] + ' / दिन ' + m[2],
        ph: 'Season ' + m[1] + ' / Araw ' + m[2],
        vn: 'Mùa ' + m[1] + ' / Ngày ' + m[2]
      }[lang];
      return lblSeasonDay;
    }

    // 7. Pajak X%
    if ((m = core.match(/^Pajak\s+([\d.,]+%)$/i))) {
      var lblTax = { id: 'Pajak', en: 'Tax', my: 'Cukai', in: 'कर', ph: 'Buwis', vn: 'Thuế' }[lang];
      return lblTax + ' ' + m[1];
    }

    // 8. Kurs: X Y = Z W
    if ((m = core.match(/^Kurs:\s*(.+)$/i))) {
      var lblRate = { id: 'Kurs', en: 'Rate', my: 'Kadar', in: 'दर', ph: 'Palitan', vn: 'Tỷ giá' }[lang];
      return lblRate + ': ' + m[1];
    }

    // 9. Kurs dasar 1 Diamond = ...
    if ((m = core.match(/^Kurs dasar\s+(.+?)\.\s*Currency↔Gold & Gold↔Diamond melalui Gold\.$/i))) {
      var lblBase = {
        id: 'Kurs dasar ' + m[1] + '. Currency↔Gold & Gold↔Diamond melalui Gold.',
        en: 'Base rate ' + m[1] + '. Currency↔Gold & Gold↔Diamond route via Gold.',
        my: 'Kadar asas ' + m[1] + '. Currency↔Gold & Gold↔Diamond melalui Gold.',
        in: 'आधार दर ' + m[1] + '। करेंसी↔गोल्ड और गोल्ड↔डायमंड गोल्ड के माध्यम से।',
        ph: 'Batayang palitan ' + m[1] + '. Currency↔Gold at Gold↔Diamond sa pamamagitan ng Gold.',
        vn: 'Tỷ giá gốc ' + m[1] + '. Quy đổi Currency↔Gold & Gold↔Diamond thông qua Gold.'
      }[lang];
      return lblBase;
    }

    // 10. Saldo: X Currency / Gold / Diamond
    if ((m = core.match(/^Saldo:\s*(.+)$/i))) {
      var lblBal = { id: 'Saldo', en: 'Balance', my: 'Baki', in: 'बैलेंस', ph: 'Balanse', vn: 'Số dư' }[lang];
      return lblBal + ': ' + m[1];
    }

    // 11. Quick exchange preview: X Currency -> Y Gold (Pajak Z%)
    if ((m = core.match(/^([\d.,]+)\s+Currency\s*→\s*([\d.,]+)\s+Gold\s*\(Pajak\s+([\d.,]+%)\)$/i))) {
      var taxWord = { id: 'Pajak', en: 'Tax', my: 'Cukai', in: 'कर', ph: 'Buwis', vn: 'Thuế' }[lang];
      return m[1] + ' Currency → ' + m[2] + ' Gold (' + taxWord + ' ' + m[3] + ')';
    }

    // 12. Successful exchange feedback
    if ((m = core.match(/^✅\s*Berhasil menukar\s+([\d.,]+\s+\w+)\s+menjadi\s+([\d.,]+\s+\w+)\s*\(Pajak\s+([\d.,]+%)\)\.?$/i))) {
      var txDone = {
        id: '✅ Berhasil menukar ' + m[1] + ' menjadi ' + m[2] + ' (Pajak ' + m[3] + ').',
        en: '✅ Exchanged ' + m[1] + ' for ' + m[2] + ' (Tax ' + m[3] + ').',
        my: '✅ Berjaya menukar ' + m[1] + ' kepada ' + m[2] + ' (Cukai ' + m[3] + ').',
        in: '✅ ' + m[1] + ' को ' + m[2] + ' में बदला गया (कर ' + m[3] + ')।',
        ph: '✅ Matagumpay na naipalit ang ' + m[1] + ' sa ' + m[2] + ' (Buwis ' + m[3] + ').',
        vn: '✅ Đã đổi thành công ' + m[1] + ' sang ' + m[2] + ' (Thuế ' + m[3] + ').'
      }[lang];
      return txDone;
    }

    // 13. Withdraw subtitle
    if ((m = core.match(/^Minimum WD:\s*(\d+)\s*Diamond\s*\|\s*Fee:\s*([\d.,]+%)\s*\(terima bersih\s*([\d.,]+)\s*USDT\)\s*\|\s*Cooldown:\s*(\d+)\s*hari\s*\|\s*Umur akun min:\s*(\d+)\s*hari\s*\|\s*Sistem:\s*(\S+)\s*\(wajib KYC,\s*maks\s*(\d+)\s*request aktif\)$/i))) {
      return {
        id: core,
        en: 'Minimum WD: ' + m[1] + ' Diamond | Fee: ' + m[2] + ' (net ' + m[3] + ' USDT) | Cooldown: ' + m[4] + ' days | Min account age: ' + m[5] + ' days | Mode: ' + m[6] + ' (KYC required, max ' + m[7] + ' active request)',
        my: 'Minimum WD: ' + m[1] + ' Diamond | Yuran: ' + m[2] + ' (bersih ' + m[3] + ' USDT) | Tempoh tunggu: ' + m[4] + ' hari | Umur akaun min: ' + m[5] + ' hari | Sistem: ' + m[6] + ' (wajib KYC, maks ' + m[7] + ' permintaan aktif)',
        in: 'न्यूनतम निकासी: ' + m[1] + ' डायमंड | शुल्क: ' + m[2] + ' (शुद्ध ' + m[3] + ' USDT) | कूलडाउन: ' + m[4] + ' दिन | न्यूनतम खाता आयु: ' + m[5] + ' दिन | मोड: ' + m[6] + ' (KYC अनिवार्य, अधिकतम ' + m[7] + ' सक्रिय अनुरोध)',
        ph: 'Minimum WD: ' + m[1] + ' Diamond | Bayad: ' + m[2] + ' (net ' + m[3] + ' USDT) | Cooldown: ' + m[4] + ' araw | Min edad ng account: ' + m[5] + ' araw | Sistema: ' + m[6] + ' (kailangan ng KYC, max ' + m[7] + ' aktibong hiling)',
        vn: 'Rút tối thiểu: ' + m[1] + ' Diamond | Phí: ' + m[2] + ' (thực nhận ' + m[3] + ' USDT) | Chờ: ' + m[4] + ' ngày | Tuổi TK tối thiểu: ' + m[5] + ' ngày | Chế độ: ' + m[6] + ' (bắt buộc KYC, tối đa ' + m[7] + ' yêu cầu)'
      }[lang];
    }

    // 14. Gate age / cooldown / active
    if ((m = core.match(/^(\d+\s*\/\s*\d+)\s*hari$/i))) {
      var dWord = { id: 'hari', en: 'days', my: 'hari', in: 'दिन', ph: 'araw', vn: 'ngày' }[lang];
      return m[1] + ' ' + dWord;
    }
    if ((m = core.match(/^Sisa\s+(\d+)\s+hari$/i))) {
      return {
        id: core,
        en: m[1] + ' days left',
        my: 'Baki ' + m[1] + ' hari',
        in: m[1] + ' दिन शेष',
        ph: m[1] + ' araw na natitira',
        vn: 'Còn ' + m[1] + ' ngày'
      }[lang];
    }
    if ((m = core.match(/^Aktif\s+\(([^)]+)\)$/i))) {
      var actW = { id: 'Aktif', en: 'Active', my: 'Aktif', in: 'सक्रिय', ph: 'Aktibo', vn: 'Đang chờ' }[lang];
      return actW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^(\d+)\s+hari$/i))) {
      var dWord2 = { id: 'hari', en: 'days', my: 'hari', in: 'दिन', ph: 'araw', vn: 'ngày' }[lang];
      return m[1] + ' ' + dWord2;
    }

    // 15. Current Contest Period (UTC): ...
    if ((m = core.match(/^Current Contest Period \(UTC\):\s*(.+)$/i))) {
      var cpLbl = {
        id: 'Periode Kontes Saat Ini (UTC): ',
        en: 'Current Contest Period (UTC): ',
        my: 'Tempoh Peraduan Semasa (UTC): ',
        in: 'वर्तमान प्रतियोगिता अवधि (UTC): ',
        ph: 'Kasalukuyang Panahon ng Paligsahan (UTC): ',
        vn: 'Kỳ Cuộc thi Hiện tại (UTC): '
      }[lang];
      return cpLbl + m[1];
    }

    // 16. Relative time on offers (5s ago / 3m ago / 2h ago / 4d ago)
    if ((m = core.match(/^(\d+)([smhd])\s+ago$/i))) {
      var n = m[1], u = m[2].toLowerCase();
      var uMap = {
        id: { s: 'dtk lalu', m: 'mnt lalu', h: 'jam lalu', d: 'hr lalu' },
        en: { s: 's ago', m: 'm ago', h: 'h ago', d: 'd ago' },
        my: { s: 's lalu', m: 'm lalu', h: 'j lalu', d: 'h lalu' },
        in: { s: 'सेकंड पहले', m: 'मिनट पहले', h: 'घंटे पहले', d: 'दिन पहले' },
        ph: { s: 's nakaraan', m: 'm nakaraan', h: 'o nakaraan', d: 'a nakaraan' },
        vn: { s: 'giây trước', m: 'phút trước', h: 'giờ trước', d: 'ngày trước' }
      }[lang];
      return n + (u === 's' || u === 'm' || u === 'h' || u === 'd' ? (lang === 'en' ? '' : ' ') + uMap[u] : '');
    }

    // 17. Ad gate countdown & labels
    if ((m = core.match(/^IKLAN\s+(\d+)\s+DETIK$/i))) {
      return {
        id: core,
        en: 'AD ' + m[1] + ' SECONDS',
        my: 'IKLAN ' + m[1] + ' SAAT',
        in: 'विज्ञापन ' + m[1] + ' सेकंड',
        ph: 'AD ' + m[1] + ' SEGUNDO',
        vn: 'QUẢNG CÁO ' + m[1] + ' GIÂY'
      }[lang];
    }
    if ((m = core.match(/^Tunggu\s+(\d+)\s+detik\.\.\.$/i))) {
      return {
        id: core,
        en: 'Wait ' + m[1] + ' seconds...',
        my: 'Tunggu ' + m[1] + ' saat...',
        in: m[1] + ' सेकंड प्रतीक्षा करें...',
        ph: 'Maghintay ng ' + m[1] + ' segundo...',
        vn: 'Chờ ' + m[1] + ' giây...'
      }[lang];
    }
    if ((m = core.match(/^Lanjut\s+(.+)$/i))) {
      var contW = { id: 'Lanjut', en: 'Continue', my: 'Teruskan', in: 'आगे बढ़ें', ph: 'Magpatuloy', vn: 'Tiếp tục' }[lang];
      return contW + ' ' + translateCore(m[1], lang);
    }

    // 18. HUD / Shop Konsumsi dynamic strings
    if ((m = core.match(/^Batas waktu:\s*(.+)$/i))) {
      var dlW = { id: 'Batas waktu', en: 'Deadline', my: 'Had masa', in: 'समय सीमा', ph: 'Deadline', vn: 'Hạn chót' }[lang];
      return dlW + ': ' + m[1];
    }
    if ((m = core.match(/^Jadwal dimulai dalam:\s*(.+)$/i))) {
      var stW = { id: 'Jadwal dimulai dalam', en: 'Starts in', my: 'Bermula dalam', in: 'शुरू होने में', ph: 'Magsisimula sa', vn: 'Bắt đầu sau' }[lang];
      return stW + ': ' + m[1];
    }
    if ((m = core.match(/^Beri Makan\s*\(Stok:\s*(\d+)\)$/i))) {
      return {
        id: core,
        en: 'Feed (Stock: ' + m[1] + ')',
        my: 'Beri Makan (Stok: ' + m[1] + ')',
        in: 'खिलाएं (स्टॉक: ' + m[1] + ')',
        ph: 'Pakainin (Stock: ' + m[1] + ')',
        vn: 'Cho ăn (Kho: ' + m[1] + ')'
      }[lang];
    }
    if ((m = core.match(/^Beli\s*\(([^)]+)\)$/i))) {
      var buyW = { id: 'Beli', en: 'Buy', my: 'Beli', in: 'खरीदें', ph: 'Bumili', vn: 'Mua' }[lang];
      return buyW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^Beli Paket\s*\(([^)]+)\)\s*•\s*Stok:\s*(\d+)$/i))) {
      var bpW = { id: 'Beli Paket', en: 'Buy Pack', my: 'Beli Pakej', in: 'पैक खरीदें', ph: 'Bumili ng Pack', vn: 'Mua Gói' }[lang];
      var skW = { id: 'Stok', en: 'Stock', my: 'Stok', in: 'स्टॉक', ph: 'Stock', vn: 'Kho' }[lang];
      return bpW + ' (' + m[1] + ') • ' + skW + ': ' + m[2];
    }
    if ((m = core.match(/^AKTIF\s*\((\d+)\)$/i))) {
      var acW = { id: 'AKTIF', en: 'ACTIVE', my: 'AKTIF', in: 'सक्रिय', ph: 'AKTIBO', vn: 'ĐANG BẬT' }[lang];
      return acW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^Taktik terbuka \(kunci\s+([\d:]+ London)\)$/i))) {
      return {
        id: core,
        en: 'Tactics open (locks ' + m[1] + ')',
        my: 'Taktik terbuka (dikunci ' + m[1] + ')',
        in: 'रणनीति खुली (' + m[1] + ' को लॉक होगी)',
        ph: 'Bukas ang taktika (magla-lock sa ' + m[1] + ')',
        vn: 'Chiến thuật đang mở (khóa lúc ' + m[1] + ')'
      }[lang];
    }
    if ((m = core.match(/^Taktik DIKUNCI \((.+) lagi\)$/i))) {
      return {
        id: core,
        en: 'Tactics LOCKED (' + m[1] + ' left)',
        my: 'Taktik DIKUNCI (' + m[1] + ' lagi)',
        in: 'रणनीति लॉक (' + m[1] + ' शेष)',
        ph: 'NAKA-LOCK ang taktika (' + m[1] + ' pa)',
        vn: 'Đã KHÓA chiến thuật (còn ' + m[1] + ')'
      }[lang];
    }

    // 19. Wages / counts in Dana Klub & Pemain
    if ((m = core.match(/^([\d.,]+)\s+Currency\/minggu$/i))) {
      var pwW = { id: 'Currency/minggu', en: 'Currency/week', my: 'Currency/minggu', in: 'करेंसी/सप्ताह', ph: 'Currency/linggo', vn: 'Currency/tuần' }[lang];
      return m[1] + ' ' + pwW;
    }
    if ((m = core.match(/^(\d+)\s+pemain$/i))) {
      var plW = { id: 'pemain', en: 'players', my: 'pemain', in: 'खिलाड़ी', ph: 'manlalaro', vn: 'tuyển thủ' }[lang];
      return m[1] + ' ' + plW;
    }
    if ((m = core.match(/^(\d+)\s+staff$/i))) {
      var stfW = { id: 'staff', en: 'staff', my: 'staf', in: 'स्टाफ', ph: 'staff', vn: 'nhân sự' }[lang];
      return m[1] + ' ' + stfW;
    }
    if ((m = core.match(/^Total:\s*(.+)$/i))) {
      var totW = { id: 'Total', en: 'Total', my: 'Jumlah', in: 'कुल', ph: 'Kabuuan', vn: 'Tổng' }[lang];
      return totW + ': ' + m[1];
    }

    // 20. Total Pemain / Tim
    if ((m = core.match(/^Tim:\s*(.+)$/i))) {
      var tmW = { id: 'Tim', en: 'Team', my: 'Pasukan', in: 'टीम', ph: 'Koponan', vn: 'Đội' }[lang];
      return tmW + ': ' + m[1];
    }

    // 21. Currency / Gold / Diamond suffixes inside buttons or labels
    if ((m = core.match(/^(\d+)\s+LELANG AKTIF$/i))) {
      return {
        id: core,
        en: m[1] + ' ACTIVE AUCTIONS',
        my: m[1] + ' LELONGAN AKTIF',
        in: m[1] + ' सक्रिय नीलामियाँ',
        ph: m[1] + ' AKTIBONG SUBASTA',
        vn: m[1] + ' PHIÊN ĐANG MỞ'
      }[lang];
    }

    // 22. Penyebab: ...
    if ((m = core.match(/^Penyebab:\s*(.*)$/i))) {
      var csW = { id: 'Penyebab', en: 'Cause', my: 'Punca', in: 'कारण', ph: 'Dahilan', vn: 'Nguyên nhân' }[lang];
      return csW + ': ' + m[1];
    }

    // 23. Level N
    if ((m = core.match(/^Level\s+(\d+)$/i))) {
      var lvW = { id: 'Level', en: 'Level', my: 'Tahap', in: 'स्तर', ph: 'Antas', vn: 'Cấp' }[lang];
      return lvW + ' ' + m[1];
    }

    // 24. Taktik form labels (Buka dalam / Kunci dlm / Pilih POS / Tempo & Aggression values)
    if ((m = core.match(/^Buka dalam\s+(.+)$/i))) {
      var ow = { id: 'Buka dalam', en: 'Unlocks in', my: 'Dibuka dalam', in: 'खुलने में', ph: 'Magbubukas sa', vn: 'Mở sau' }[lang];
      return ow + ' ' + m[1];
    }
    if ((m = core.match(/^Kunci dlm\s+(.+)$/i))) {
      var lw = { id: 'Kunci dlm', en: 'Locks in', my: 'Dikunci dlm', in: 'लॉक होने में', ph: 'Magla-lock sa', vn: 'Khóa sau' }[lang];
      return lw + ' ' + m[1];
    }
    if ((m = core.match(/^(Defensive|Balanced|Aggressive)\s*\((\d+)\)$/i))) {
      var stWord = translateCore(m[1], lang);
      return stWord + ' (' + m[2] + ')';
    }
    if ((m = core.match(/^Pilih\s+(TOP|JUNGLE|MID|ADC|SUPPORT)$/i))) {
      var pickW = { id: 'Pilih', en: 'Select', my: 'Pilih', in: 'चुनें', ph: 'Pumili ng', vn: 'Chọn' }[lang];
      return pickW + ' ' + m[1].toUpperCase();
    }

    // 25. Hourly drain & match energy & USDT Solana labels
    if ((m = core.match(/^(-?[\d.,]+%)\s*\/\s*jam$/i))) {
      var hrW = { id: 'jam', en: 'hr', my: 'jam', in: 'घंटा', ph: 'oras', vn: 'giờ' }[lang];
      return m[1] + ' / ' + hrW;
    }
    if ((m = core.match(/^([\d.,]+[–-][\d.,]+%)\s+Energi$/i))) {
      var enW = { id: 'Energi', en: 'Energy', my: 'Tenaga', in: 'ऊर्जा', ph: 'Enerhiya', vn: 'Năng lượng' }[lang];
      return m[1] + ' ' + enW;
    }
    if ((m = core.match(/^\(Reward\s+([\d.,]+\s+\w+)\)$/i))) {
      var rwW = { id: 'Reward', en: 'Reward', my: 'Ganjaran', in: 'पुरस्कार', ph: 'Premyo', vn: 'Thưởng' }[lang];
      return '(' + rwW + ' ' + m[1] + ')';
    }
    if ((m = core.match(/^atau\s+([\d.,]+\s+USDT\s*\(Solana\))$/i))) {
      var orW = { id: 'atau', en: 'or', my: 'atau', in: 'या', ph: 'o', vn: 'hoặc' }[lang];
      return orW + ' ' + m[1];
    }
    if ((m = core.match(/^QRIS\s+(.+)$/i))) {
      return 'QRIS ' + m[1].replace(/DANA Bisnis/i, { id: 'DANA Bisnis', en: 'DANA Business', my: 'DANA Perniagaan', in: 'DANA बिज़नेस', ph: 'DANA Business', vn: 'DANA Doanh nghiệp' }[lang]);
    }
    if ((m = core.match(/^Wallet Crypto\s*\(([^)]+)\)$/i))) {
      var wcW = { id: 'Wallet Crypto', en: 'Crypto Wallet', my: 'Dompet Kripto', in: 'क्रिप्टो वॉलेट', ph: 'Crypto Wallet', vn: 'Ví Crypto' }[lang];
      return wcW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^([A-Za-z]+)\s*\(([\d.,]+)\s+Diamond\s*\+\s*([\d.,]+)\s+Bonus Gold\s*—\s*(.+)\)$/i))) {
      var bgW = { id: 'Bonus Gold', en: 'Bonus Gold', my: 'Bonus Gold', in: 'बोनस गोल्ड', ph: 'Bonus Gold', vn: 'Gold Tặng thêm' }[lang];
      return m[1] + ' (' + m[2] + ' Diamond + ' + m[3] + ' ' + bgW + ' — ' + m[4] + ')';
    }
    if ((m = core.match(/^(\d+)\s+match$/i))) {
      var mtW = { id: 'match', en: 'matches', my: 'perlawanan', in: 'मैच', ph: 'laban', vn: 'trận' }[lang];
      return m[1] + ' ' + mtW;
    }

    // 26. Financial Market dynamic balances/withdrawals/queue
    if ((m = core.match(/^Saldo\s+(Currency|Gold|Diamond)\s+tidak mencukupi\s*\(tersedia:\s*([^)]+)\)\.?$/i))) {
      return {
        id: core,
        en: 'Insufficient ' + m[1] + ' balance (available: ' + m[2] + ').',
        my: 'Baki ' + m[1] + ' tidak mencukupi (tersedia: ' + m[2] + ').',
        in: 'अपर्याप्त ' + m[1] + ' बैलेंस (उपलब्ध: ' + m[2] + ')।',
        ph: 'Kulang ang balanse ng ' + m[1] + ' (magagamit: ' + m[2] + ').',
        vn: 'Số dư ' + m[1] + ' không đủ (khả dụng: ' + m[2] + ').'
      }[lang];
    }
    if ((m = core.match(/^Ajukan request withdraw\s+(\d+)\s+Diamond ke antrean server\?$/i))) {
      return {
        id: core,
        en: 'Submit withdraw request for ' + m[1] + ' Diamond to the server queue?',
        my: 'Hantar permintaan pengeluaran ' + m[1] + ' Diamond ke giliran pelayan?',
        in: 'सर्वर कतार में ' + m[1] + ' डायमंड निकासी अनुरोध जमा करें?',
        ph: 'Ipasa ang kahilingang mag-withdraw ng ' + m[1] + ' Diamond sa pila ng server?',
        vn: 'Gửi yêu cầu rút ' + m[1] + ' Diamond vào hàng đợi máy chủ?'
      }[lang];
    }
    if ((m = core.match(/^Fee\s+([\d.,]+%)\s*\(-([\d.,]+)\s+Diamond\)$/i))) {
      var fW = { id: 'Fee', en: 'Fee', my: 'Yuran', in: 'शुल्क', ph: 'Bayad', vn: 'Phí' }[lang];
      return fW + ' ' + m[1] + ' (-' + m[2] + ' Diamond)';
    }
    if ((m = core.match(/^Net diterima:\s*(.+)$/i))) {
      var nrW = { id: 'Net diterima', en: 'Net received', my: 'Bersih diterima', in: 'शुद्ध प्राप्ति', ph: 'Net na matatanggap', vn: 'Thực nhận' }[lang];
      return nrW + ': ' + m[1];
    }
    if ((m = core.match(/^Mode:\s*Antrean\s*\(Queue\)$/i))) {
      return { id: core, en: 'Mode: Server Queue', my: 'Mod: Giliran Pelayan', in: 'मोड: सर्वर कतार', ph: 'Mode: Pila ng Server', vn: 'Chế độ: Hàng đợi Máy chủ' }[lang];
    }

    // 27. Admin Dashboard & Game dynamic alerts/confirms/counters
    if ((m = core.match(/^(\d+)\s+ANTREAN AKTIF$/i))) {
      return {
        id: core,
        en: m[1] + ' ACTIVE QUEUE',
        my: m[1] + ' GILIRAN AKTIF',
        in: m[1] + ' सक्रिय कतार',
        ph: m[1] + ' AKTIBONG PILA',
        vn: m[1] + ' ĐANG CHỜ DUYỆT'
      }[lang];
    }
    if ((m = core.match(/^(\d+)\s+AKUN DITANDAI$/i))) {
      return {
        id: core,
        en: m[1] + ' FLAGGED ACCOUNTS',
        my: m[1] + ' AKAUN DITANDAI',
        in: m[1] + ' चिह्नित खाते',
        ph: m[1] + ' NA-FLAG NA ACCOUNT',
        vn: m[1] + ' TÀI KHOẢN BỊ GẮN CỜ'
      }[lang];
    }
    if ((m = core.match(/^Setara\s+([\d.,]+)\s+(Diamond|D)(.*)$/i))) {
      var eqW = { id: 'Setara', en: 'Equivalent to', my: 'Setara', in: 'समतुल्य', ph: 'Katumbas ng', vn: 'Tương đương' }[lang];
      return eqW + ' ' + m[1] + ' ' + m[2] + m[3];
    }
    if ((m = core.match(/^Dari\s*\(([^)]+)\)$/i))) {
      var frW = { id: 'Dari', en: 'From', my: 'Dari', in: 'से', ph: 'Mula sa', vn: 'Từ' }[lang];
      return frW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^Ke\s*\(([^)]+)\)$/i))) {
      var toW = { id: 'Ke', en: 'To', my: 'Ke', in: 'को', ph: 'Papunta sa', vn: 'Sang' }[lang];
      return toW + ' (' + m[1] + ')';
    }
    if ((m = core.match(/^Pilih pemain untuk dilepas ke pasar transfer\s*\(Market tax\s*([\d.,]+%)\s*\+\s*listing fee\s*([\d.,]+%)\)\.?$/i))) {
      return {
        id: core,
        en: 'Select a player to list on the transfer market (Market tax ' + m[1] + ' + listing fee ' + m[2] + ').',
        my: 'Pilih pemain untuk disenaraikan di pasaran pemindahan (Cukai pasaran ' + m[1] + ' + yuran penyenaraian ' + m[2] + ').',
        in: 'ट्रांसफर मार्केट में सूचीबद्ध करने के लिए खिलाड़ी चुनें (मार्केट टैक्स ' + m[1] + ' + लिस्टिंग शुल्क ' + m[2] + ')।',
        ph: 'Pumili ng manlalaro na ibebenta sa transfer market (Buwis sa merkado ' + m[1] + ' + listing fee ' + m[2] + ').',
        vn: 'Chọn tuyển thủ để đăng bán lên thị trường chuyển nhượng (Thuế ' + m[1] + ' + phí niêm yết ' + m[2] + ').'
      }[lang];
    }
    if ((m = core.match(/^Gold tidak cukup!\s*Dibutuhkan\s*([\d.,]+\s+Gold)\.?$/i))) {
      return {
        id: core,
        en: 'Not enough Gold! Requires ' + m[1] + '.',
        my: 'Gold tidak mencukupi! Diperlukan ' + m[1] + '.',
        in: 'पर्याप्त गोल्ड नहीं है! आवश्यक: ' + m[1] + '।',
        ph: 'Hindi sapat ang Gold! Kailangan ng ' + m[1] + '.',
        vn: 'Không đủ Gold! Cần ' + m[1] + '.'
      }[lang];
    }
    if ((m = core.match(/^Yakin ingin membeli\s+(.+?)\s+seharga\s+([\d.,]+\s+Gold)\?$/i))) {
      return {
        id: core,
        en: 'Are you sure you want to buy ' + m[1] + ' for ' + m[2] + '?',
        my: 'Adakah anda pasti mahu membeli ' + m[1] + ' dengan harga ' + m[2] + '?',
        in: 'क्या आप वाकई ' + m[1] + ' को ' + m[2] + ' में खरीदना चाहते हैं?',
        ph: 'Sigurado ka bang gusto mong bilhin si ' + m[1] + ' sa halagang ' + m[2] + '?',
        vn: 'Bạn có chắc muốn mua ' + m[1] + ' với giá ' + m[2] + '?'
      }[lang];
    }
    if ((m = core.match(/^Yakin ingin menjual\s+(.+?)\?\s*Anda akan mendapat\s+([\d.,]+\s+Gold)\.?$/i))) {
      return {
        id: core,
        en: 'Sell ' + m[1] + '? You will receive ' + m[2] + '.',
        my: 'Jual ' + m[1] + '? Anda akan menerima ' + m[2] + '.',
        in: m[1] + ' बेचें? आपको ' + m[2] + ' प्राप्त होंगे।',
        ph: 'Ibenta si ' + m[1] + '? Makakakuha ka ng ' + m[2] + '.',
        vn: 'Bán ' + m[1] + '? Bạn sẽ nhận được ' + m[2] + '.'
      }[lang];
    }
    if ((m = core.match(/^Berhasil membeli\s+(.+?)!$/i))) {
      var bOk = { id: 'Berhasil membeli', en: 'Successfully purchased', my: 'Berjaya membeli', in: 'सफलतापूर्वक खरीदा गया:', ph: 'Matagumpay na nabili si', vn: 'Đã mua thành công' }[lang];
      return bOk + ' ' + m[1] + '!';
    }
    if ((m = core.match(/^Berhasil menjual\s+(.+?)!$/i))) {
      var sOk = { id: 'Berhasil menjual', en: 'Successfully sold', my: 'Berjaya menjual', in: 'सफलतापूर्वक बेचा गया:', ph: 'Matagumpay na naibenta si', vn: 'Đã bán thành công' }[lang];
      return sOk + ' ' + m[1] + '!';
    }

    // 28. Admin Dashboard additional dynamic patterns
    if ((m = core.match(/^([\d.,]+)\s+USDT\s*\(Dompet\s*\+\s*Antrean\)$/i))) {
      return {
        id: core,
        en: m[1] + ' USDT (Wallet + Queue)',
        my: m[1] + ' USDT (Dompet + Giliran)',
        in: m[1] + ' USDT (वॉलेट + कतार)',
        ph: m[1] + ' USDT (Wallet + Pila)',
        vn: m[1] + ' USDT (Ví + Hàng đợi)'
      }[lang];
    }
    if ((m = core.match(/^≈\s*([\d.,]+)\s+USDT\s*\(([\d.,]+)\s+D\s+dompet\s*\+\s*([\d.,]+)\s+D\s+antrean\)$/i))) {
      return {
        id: core,
        en: '≈ ' + m[1] + ' USDT (' + m[2] + ' D wallet + ' + m[3] + ' D queue)',
        my: '≈ ' + m[1] + ' USDT (' + m[2] + ' D dompet + ' + m[3] + ' D giliran)',
        in: '≈ ' + m[1] + ' USDT (' + m[2] + ' D वॉलेट + ' + m[3] + ' D कतार)',
        ph: '≈ ' + m[1] + ' USDT (' + m[2] + ' D wallet + ' + m[3] + ' D pila)',
        vn: '≈ ' + m[1] + ' USDT (' + m[2] + ' D ví + ' + m[3] + ' D hàng đợi)'
      }[lang];
    }
    if ((m = core.match(/^Kas Platform:\s*(.+?)\s*•\s*Lelang Aktif:\s*(\d+)$/i))) {
      return {
        id: core,
        en: 'Platform Treasury: ' + m[1] + ' • Active Auctions: ' + m[2],
        my: 'Perbendaharaan Platform: ' + m[1] + ' • Lelongan Aktif: ' + m[2],
        in: 'प्लेटफ़ॉर्म कोष: ' + m[1] + ' • सक्रिय नीलामी: ' + m[2],
        ph: 'Kaban ng Platform: ' + m[1] + ' • Aktibong Subasta: ' + m[2],
        vn: 'Quỹ Nền tảng: ' + m[1] + ' • Đấu giá Đang mở: ' + m[2]
      }[lang];
    }
    if ((m = core.match(/^Kas Platform:\s*(.+?)\s*•\s*Terikat:\s*(.+?)\s*•\s*FREE:\s*(.+?)\s*•\s*Lelang:\s*(.+)$/i))) {
      return {
        id: core,
        en: 'Platform Treasury: ' + m[1] + ' • Bound: ' + m[2] + ' • FREE: ' + m[3] + ' • Auctions: ' + m[4],
        my: 'Perbendaharaan Platform: ' + m[1] + ' • Terikat: ' + m[2] + ' • FREE: ' + m[3] + ' • Lelongan: ' + m[4],
        in: 'प्लेटफ़ॉर्म कोष: ' + m[1] + ' • बद्ध: ' + m[2] + ' • FREE: ' + m[3] + ' • नीलामी: ' + m[4],
        ph: 'Kaban ng Platform: ' + m[1] + ' • Nakatali: ' + m[2] + ' • FREE: ' + m[3] + ' • Subasta: ' + m[4],
        vn: 'Quỹ Nền tảng: ' + m[1] + ' • Đã gắn kết: ' + m[2] + ' • TỰ DO: ' + m[3] + ' • Đấu giá: ' + m[4]
      }[lang];
    }
    if ((m = core.match(/^(\d+)\s+PENDING_VERIFICATION$/i))) {
      var pvW = {
        id: 'PENDING_VERIFICATION',
        en: 'PENDING VERIFICATION',
        my: 'MENUNGGU PENGESAHAN',
        in: 'सत्यापन लंबित',
        ph: 'Naghihintay ng Pagberipika',
        vn: 'CHỜ XÁC MINH'
      }[lang];
      return m[1] + ' ' + pvW;
    }
    if ((m = core.match(/^Pemain\s+(.+?)\s+berhasil ditambahkan ke Market!$/i))) {
      return {
        id: core,
        en: 'Player ' + m[1] + ' added to Market!',
        my: 'Pemain ' + m[1] + ' berjaya ditambah ke Pasaran!',
        in: 'खिलाड़ी ' + m[1] + ' मार्केट में जोड़ा गया!',
        ph: 'Matagumpay na naidagdag sa Merkado si ' + m[1] + '!',
        vn: 'Đã thêm tuyển thủ ' + m[1] + ' vào Thị trường!'
      }[lang];
    }
    if ((m = core.match(/^Yakin ingin mereset saldo keuangan ke saldo awal\s*\(([^)]+)\)\?$/i))) {
      return {
        id: core,
        en: 'Are you sure you want to reset financial balances to defaults (' + m[1] + ')?',
        my: 'Adakah anda pasti mahu menetapkan semula baki kewangan ke asal (' + m[1] + ')?',
        in: 'क्या आप वाकई वित्तीय शेष को प्रारंभिक मान (' + m[1] + ') पर रीसेट करना चाहते हैं?',
        ph: 'Sigurado ka bang gusto mong i-reset ang mga balanse sa panimula (' + m[1] + ')?',
        vn: 'Bạn có chắc muốn đặt lại số dư tài chính về mặc định (' + m[1] + ')?'
      }[lang];
    }
    if ((m = core.match(/^Saldo server berhasil direset ke\s+(.+?)!$/i))) {
      return {
        id: core,
        en: 'Server balances reset to ' + m[1] + '!',
        my: 'Baki pelayan berjaya ditetapkan semula ke ' + m[1] + '!',
        in: 'सर्वर बैलेंस ' + m[1] + ' पर रीसेट हो गया!',
        ph: 'Matagumpay na na-reset ang server balance sa ' + m[1] + '!',
        vn: 'Đã đặt lại số dư máy chủ về ' + m[1] + '!'
      }[lang];
    }
    if ((m = core.match(/^Link verifikasi dikirim ke\s+(.+?)\.\s*Klik link di inbox\/spam,\s*lalu logout\s*&\s*login ulang\.$/i))) {
      return {
        id: core,
        en: 'Verification link sent to ' + m[1] + '. Click the link in inbox/spam, then log out & log back in.',
        my: 'Pautan pengesahan dihantar ke ' + m[1] + '. Klik pautan di peti masuk/spam, kemudian log keluar & log masuk semula.',
        in: 'सत्यापन लिंक ' + m[1] + ' पर भेजा गया। इनबॉक्स/स्पैम में लिंक पर क्लिक करें, फिर लॉग आउट करके पुनः लॉगिन करें।',
        ph: 'Naipadala ang verification link sa ' + m[1] + '. I-click ito sa inbox/spam, pagkatapos ay mag-logout at mag-login muli.',
        vn: 'Liên kết xác minh đã gửi tới ' + m[1] + '. Nhấn liên kết trong hộp thư/spam rồi đăng xuất & đăng nhập lại.'
      }[lang];
    }
    if ((m = core.match(/^Gagal mengirim email verifikasi:\s*(.+)$/i))) {
      var fvW = { id: 'Gagal mengirim email verifikasi', en: 'Failed to send verification email', my: 'Gagal menghantar e-mel pengesahan', in: 'सत्यापन ईमेल भेजने में विफल', ph: 'Nabigong magpadala ng verification email', vn: 'Gửi email xác minh thất bại' }[lang];
      return fvW + ': ' + m[1];
    }
    if ((m = core.match(/^UID disalin:\s*(.+)$/i))) {
      var ucW = { id: 'UID disalin', en: 'UID copied', my: 'UID disalin', in: 'UID कॉपी किया गया', ph: 'Nakopya ang UID', vn: 'Đã sao chép UID' }[lang];
      return ucW + ': ' + m[1];
    }
    if ((m = core.match(/^UID Anda:\s*(.+)$/i))) {
      var uyW = { id: 'UID Anda', en: 'Your UID', my: 'UID Anda', in: 'आपका UID', ph: 'Iyong UID', vn: 'UID của bạn' }[lang];
      return uyW + ': ' + m[1];
    }

    // 29. Academy / Staff / Office / Stadium / Training / Tactics / Match / Errors dynamic patterns
    if ((m = core.match(/^Gold tidak cukup!\s*Butuh\s+(.+)$/i))) {
      return {
        id: core,
        en: 'Not enough Gold! Needs ' + m[1],
        my: 'Gold tidak mencukupi! Perlukan ' + m[1],
        in: 'पर्याप्त गोल्ड नहीं है! आवश्यक: ' + m[1],
        ph: 'Hindi sapat ang Gold! Kailangan ng ' + m[1],
        vn: 'Không đủ Gold! Cần ' + m[1]
      }[lang];
    }
    if ((m = core.match(/^Scout pemain muda seharga\s+(.+)\?$/i))) {
      return {
        id: core,
        en: 'Scout youth player for ' + m[1] + '?',
        my: 'Tinjau pemain muda dengan harga ' + m[1] + '?',
        in: m[1] + ' में युवा खिलाड़ी स्काउट करें?',
        ph: 'Mag-scout ng batang manlalaro sa halagang ' + m[1] + '?',
        vn: 'Tìm tuyển thủ trẻ với giá ' + m[1] + '?'
      }[lang];
    }
    if ((m = core.match(/^Upgrade akademi ke level\s+(\d+)\s+seharga\s+(.+)\?$/i)) || (m = core.match(/^Upgrade akademi ke level\s+(\d+)(.*)$/i))) {
      return {
        id: core,
        en: 'Upgrade academy to level ' + m[1] + (m[2] || ''),
        my: 'Naik taraf akademi ke tahap ' + m[1] + (m[2] || ''),
        in: 'अकादमी को स्तर ' + m[1] + ' पर अपग्रेड करें' + (m[2] || ''),
        ph: 'I-upgrade ang akademya sa antas ' + m[1] + (m[2] || ''),
        vn: 'Nâng cấp học viện lên cấp ' + m[1] + (m[2] || '')
      }[lang];
    }
    if ((m = core.match(/^Akademi berhasil di-upgrade ke level\s+(\d+)(.*)$/i))) {
      return {
        id: core,
        en: 'Academy upgraded to level ' + m[1] + (m[2] || ''),
        my: 'Akademi berjaya dinaik taraf ke tahap ' + m[1] + (m[2] || ''),
        in: 'अकादमी स्तर ' + m[1] + ' पर अपग्रेड हो गई!' + (m[2] || ''),
        ph: 'Matagumpay na na-upgrade ang akademya sa antas ' + m[1] + (m[2] || ''),
        vn: 'Đã nâng cấp học viện lên cấp ' + m[1] + (m[2] || '')
      }[lang];
    }
    if ((m = core.match(/^Yakin ingin upgrade fasilitas ke "([^"]+)" seharga\s+([\d.,]+\s+Gold)\?$/i))) {
      return {
        id: core,
        en: 'Upgrade office facility to "' + m[1] + '" for ' + m[2] + '?',
        my: 'Naik taraf kemudahan pejabat kepada "' + m[1] + '" dengan harga ' + m[2] + '?',
        in: 'कार्यालय सुविधा को "' + m[1] + '" पर ' + m[2] + ' में अपग्रेड करें?',
        ph: 'I-upgrade ang pasilidad sa "' + m[1] + '" sa halagang ' + m[2] + '?',
        vn: 'Nâng cấp văn phòng lên "' + m[1] + '" với giá ' + m[2] + '?'
      }[lang];
    }
    if ((m = core.match(/^Fasilitas berhasil di-upgrade ke\s+(.+?)!$/i))) {
      return {
        id: core,
        en: 'Facility upgraded to ' + m[1] + '!',
        my: 'Kemudahan berjaya dinaik taraf ke ' + m[1] + '!',
        in: 'सुविधा ' + m[1] + ' पर अपग्रेड हो गई!',
        ph: 'Matagumpay na na-upgrade ang pasilidad sa ' + m[1] + '!',
        vn: 'Đã nâng cấp cơ sở vật chất lên ' + m[1] + '!'
      }[lang];
    }
    if ((m = core.match(/^Yakin ingin upgrade ke\s+(.+?)\s+seharga\s+([\d.,]+\s+Gold)\?$/i))) {
      return {
        id: core,
        en: 'Upgrade to ' + m[1] + ' for ' + m[2] + '?',
        my: 'Naik taraf ke ' + m[1] + ' dengan harga ' + m[2] + '?',
        in: m[2] + ' में ' + m[1] + ' पर अपग्रेड करें?',
        ph: 'I-upgrade sa ' + m[1] + ' sa halagang ' + m[2] + '?',
        vn: 'Nâng cấp lên ' + m[1] + ' với giá ' + m[2] + '?'
      }[lang];
    }
    if ((m = core.match(/^Stadion berhasil di-upgrade ke\s+(.+?)!$/i))) {
      return {
        id: core,
        en: 'Stadium upgraded to ' + m[1] + '!',
        my: 'Stadium berjaya dinaik taraf ke ' + m[1] + '!',
        in: 'स्टेडियम ' + m[1] + ' पर अपग्रेड हो गया!',
        ph: 'Matagumpay na na-upgrade ang estadyum sa ' + m[1] + '!',
        vn: 'Đã nâng cấp sân vận động lên ' + m[1] + '!'
      }[lang];
    }
    if ((m = core.match(/^(Upgrade|Rekrut)\s+(.+?)\s+ke Level\s+(\d+)\s+seharga\s+([\d.,]+\s+Gold)\?$/i))) {
      var act = m[1].toLowerCase() === 'upgrade';
      return {
        id: core,
        en: (act ? 'Upgrade ' : 'Recruit ') + m[2] + ' to Level ' + m[3] + ' for ' + m[4] + '?',
        my: (act ? 'Naik taraf ' : 'Rekrut ') + m[2] + ' ke Tahap ' + m[3] + ' dengan harga ' + m[4] + '?',
        in: m[2] + ' को ' + m[4] + ' में स्तर ' + m[3] + ' पर ' + (act ? 'अपग्रेड' : 'भर्ती') + ' करें?',
        ph: (act ? 'I-upgrade si ' : 'I-recruit si ') + m[2] + ' sa Antas ' + m[3] + ' sa halagang ' + m[4] + '?',
        vn: (act ? 'Nâng cấp ' : 'Tuyển ') + m[2] + ' lên Cấp ' + m[3] + ' với giá ' + m[4] + '?'
      }[lang];
    }
    if ((m = core.match(/^(.+?)\s+berhasil\s+(di-upgrade|direkrut)\s+ke Level\s+(\d+)!$/i))) {
      var isUpg = m[2].toLowerCase() === 'di-upgrade';
      return {
        id: core,
        en: m[1] + (isUpg ? ' upgraded' : ' recruited') + ' to Level ' + m[3] + '!',
        my: m[1] + (isUpg ? ' berjaya dinaik taraf' : ' berjaya direkrut') + ' ke Tahap ' + m[3] + '!',
        in: m[1] + ' स्तर ' + m[3] + ' पर ' + (isUpg ? 'अपग्रेड' : 'भर्ती') + ' हो गया!',
        ph: 'Matagumpay na ' + (isUpg ? 'na-upgrade' : 'na-recruit') + ' si ' + m[1] + ' sa Antas ' + m[3] + '!',
        vn: m[1] + (isUpg ? ' đã được nâng cấp' : ' đã được tuyển') + ' lên Cấp ' + m[3] + '!'
      }[lang];
    }
    if ((m = core.match(/^Berhasil!\s*(.+?)\s+meningkat dari\s+(\d+)\s+menjadi\s+(\d+)\s+\((\+\d+\s+Skill)\)\.\s*Kuota latihan hari ini selesai\.$/i))) {
      return {
        id: core,
        en: 'Success! ' + m[1] + ' increased from ' + m[2] + ' to ' + m[3] + ' (' + m[4] + '). Daily training quota completed.',
        my: 'Berjaya! ' + m[1] + ' meningkat dari ' + m[2] + ' kepada ' + m[3] + ' (' + m[4] + '). Kuota latihan hari ini selesai.',
        in: 'सफल! ' + m[1] + ' ' + m[2] + ' से बढ़कर ' + m[3] + ' (' + m[4] + ') हो गया। आज का प्रशिक्षण कोटा पूरा हुआ।',
        ph: 'Tagumpay! Tumaas si ' + m[1] + ' mula ' + m[2] + ' patungong ' + m[3] + ' (' + m[4] + '). Tapos na ang pagsasanay ngayon.',
        vn: 'Thành công! ' + m[1] + ' tăng từ ' + m[2] + ' lên ' + m[3] + ' (' + m[4] + '). Đã hoàn thành lượt tập hôm nay.'
      }[lang];
    }
    if ((m = core.match(/^Energi terpakai:\s*(-\d+%)\s*•\s*Sisa Energi:\s*(\d+\/\d+%)\s*•\s*Reward:\s*(\+[\d.,]+\s+Currency)$/i))) {
      return {
        id: core,
        en: 'Energy used: ' + m[1] + ' • Remaining Energy: ' + m[2] + ' • Reward: ' + m[3],
        my: 'Tenaga digunakan: ' + m[1] + ' • Baki Tenaga: ' + m[2] + ' • Ganjaran: ' + m[3],
        in: 'उपयोग की गई ऊर्जा: ' + m[1] + ' • शेष ऊर्जा: ' + m[2] + ' • पुरस्कार: ' + m[3],
        ph: 'Nagamit na Enerhiya: ' + m[1] + ' • Natitirang Enerhiya: ' + m[2] + ' • Premyo: ' + m[3],
        vn: 'Năng lượng tiêu hao: ' + m[1] + ' • Còn lại: ' + m[2] + ' • Thưởng: ' + m[3]
      }[lang];
    }
    if ((m = core.match(/^Formasi dan strategi tidak dapat diubah dari\s+([\d:]+)\s+hingga\s+([\d:]+)\s+London\.$/i))) {
      return {
        id: core,
        en: 'Formation and strategy cannot be changed from ' + m[1] + ' to ' + m[2] + ' London.',
        my: 'Formasi dan strategi tidak boleh ditukar dari ' + m[1] + ' hingga ' + m[2] + ' London.',
        in: 'लंदन समयानुसार ' + m[1] + ' से ' + m[2] + ' तक फ़ॉर्मेशन और रणनीति बदली नहीं जा सकती।',
        ph: 'Hindi mababago ang pormasyon at estratehiya mula ' + m[1] + ' hanggang ' + m[2] + ' London.',
        vn: 'Không thể thay đổi đội hình và chiến thuật từ ' + m[1] + ' đến ' + m[2] + ' London.'
      }[lang];
    }
    if ((m = core.match(/^Atur formasi & strategi sebelum penguncian otomatis pukul\s+([\d:]+)\s+London\s*\(Match\s+([\d:]+)\s+London\)\.$/i))) {
      return {
        id: core,
        en: 'Set formation & strategy before automatic lock at ' + m[1] + ' London (Match ' + m[2] + ' London).',
        my: 'Atur formasi & strategi sebelum penguncian automatik pada ' + m[1] + ' London (Perlawanan ' + m[2] + ' London).',
        in: m[1] + ' लंदन पर स्वचालित लॉक से पहले फ़ॉर्मेशन और रणनीति सेट करें (मैच ' + m[2] + ' लंदन)।',
        ph: 'Itakda ang pormasyon at estratehiya bago ang lock sa ' + m[1] + ' London (Laban ' + m[2] + ' London).',
        vn: 'Thiết lập đội hình & chiến thuật trước khi tự động khóa lúc ' + m[1] + ' London (Trận đấu ' + m[2] + ' London).'
      }[lang];
    }
    if ((m = core.match(/^Menang:\s*(\+\S+)\s+Currency\s*\|\s*Seri:\s*(\+\S+)\s+Currency\s*\|\s*Kalah:\s*(\+\S+)\s+Currency$/i))) {
      return {
        id: core,
        en: 'Win: ' + m[1] + ' Currency | Draw: ' + m[2] + ' Currency | Loss: ' + m[3] + ' Currency',
        my: 'Menang: ' + m[1] + ' Currency | Seri: ' + m[2] + ' Currency | Kalah: ' + m[3] + ' Currency',
        in: 'जीत: ' + m[1] + ' करेंसी | ड्रॉ: ' + m[2] + ' करेंसी | हार: ' + m[3] + ' करेंसी',
        ph: 'Panalo: ' + m[1] + ' Currency | Tabla: ' + m[2] + ' Currency | Talo: ' + m[3] + ' Currency',
        vn: 'Thắng: ' + m[1] + ' Currency | Hòa: ' + m[2] + ' Currency | Thua: ' + m[3] + ' Currency'
      }[lang];
    }
    if ((m = core.match(/^(\d+\s*\/\s*\d+)\s+Match$/i))) {
      var mWord = { id: 'Match', en: 'Matches', my: 'Perlawanan', in: 'मैच', ph: 'Laban', vn: 'Trận' }[lang];
      return m[1] + ' ' + mWord;
    }
    if ((m = core.match(/^(Login gagal|Registrasi gagal|Gagal upload foto|Gagal ubah password|Gagal menyimpan prediksi|Gagal memuat riwayat|Gagal):\s*(.+)$/i))) {
      var errMap = {
        'login gagal': { id: 'Login gagal', en: 'Login failed', my: 'Log masuk gagal', in: 'लॉगिन विफल', ph: 'Nabigo ang pag-login', vn: 'Đăng nhập thất bại' },
        'registrasi gagal': { id: 'Registrasi gagal', en: 'Registration failed', my: 'Pendaftaran gagal', in: 'पंजीकरण विफल', ph: 'Nabigo ang pagpaparehistro', vn: 'Đăng ký thất bại' },
        'gagal upload foto': { id: 'Gagal upload foto', en: 'Failed to upload photo', my: 'Gagal memuat naik foto', in: 'फ़ोटो अपलोड विफल', ph: 'Nabigong mag-upload ng larawan', vn: 'Tải ảnh lên thất bại' },
        'gagal ubah password': { id: 'Gagal ubah password', en: 'Failed to change password', my: 'Gagal menukar kata laluan', in: 'पासवर्ड बदलने में विफल', ph: 'Nabigong palitan ang password', vn: 'Đổi mật khẩu thất bại' },
        'gagal menyimpan prediksi': { id: 'Gagal menyimpan prediksi', en: 'Failed to save prediction', my: 'Gagal menyimpan ramalan', in: 'भविष्यवाणी सहेजने में विफल', ph: 'Nabigong i-save ang hula', vn: 'Lưu dự đoán thất bại' },
        'gagal memuat riwayat': { id: 'Gagal memuat riwayat', en: 'Failed to load history', my: 'Gagal memuatkan sejarah', in: 'इतिहास लोड करने में विफल', ph: 'Nabigong i-load ang kasaysayan', vn: 'Không thể tải lịch sử' },
        'gagal': { id: 'Gagal', en: 'Failed', my: 'Gagal', in: 'विफल', ph: 'Nabigo', vn: 'Thất bại' }
      };
      var ek = errMap[m[1].toLowerCase()];
      if (ek) return ek[lang] + ': ' + m[2];
    }

    return null;
  }

  function normalizeWs(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  // Peel common leading emoji/symbol tokens so variations across pages ("💰 Dana Klub" vs "Dana Klub") match cleanly
  var LEADING_EMOJI_RE = /^([\u2190-\u21FF\u2300-\u23FF\u25A0-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\uFE0F\u200D✓✔✕✖❌✅⚠️⏳🔔✉️🔍🏠💰📈🎁👥🧠⚔️💪🛒🔄🎓🏢👨‍💻🏟️🔮⚖️🔨👤💎🟡🎟️💼📊🕒🏆💬💵💸📋📜💳🪙🔐🔑🔒🔓🛡️👑🔙📺▶➕➖📦📱🌟⭐🌐📘📷]+)\s+(.+)$/;

  function translateCore(core, lang) {
    if (!core) return core;
    var col = LANG_COL[lang];
    if (col === undefined) return core;

    var row = TEXT_MAP[core];
    if (row) return row[col];

    var dyn = applyDynamicPatterns(core, lang);
    if (dyn !== null) return dyn;

    var em = core.match(LEADING_EMOJI_RE);
    if (em) {
      var prefix = em[1];
      var rest = em[2].trim();
      var restRow = TEXT_MAP[rest];
      if (restRow) return prefix + ' ' + restRow[col];
      var restDyn = applyDynamicPatterns(rest, lang);
      if (restDyn !== null) return prefix + ' ' + restDyn;
    }

    return core;
  }

  function translateString(raw, lang) {
    if (typeof raw !== 'string') return raw;
    var lead = raw.match(/^\s*/)[0];
    var trail = raw.match(/\s*$/)[0];
    var core = normalizeWs(raw);
    if (!core) return raw;
    var out = translateCore(core, lang);
    if (out === core) return raw;
    return lead + out + trail;
  }

  var PROTECTED_SELECTOR = [
    '[data-i18n-ignore]',
    '[data-no-i18n]',
    '.lang-switcher-wrap',
    'script',
    'style',
    'noscript',
    'textarea',
    'code',
    '#userName',
    '#clubName',
    '#infoTeamName',
    '#homeTeamName',
    '#awayTeamName',
    '#profileReferralCodeInline',
    '#solanaWalletAddressText',
    '#refPageLinkInput',
    '#referralCodeDisplay',
    '#referralInviteLinkInput',
    '#dailyDdClock',
    '#jamServerFinal',
    '.offers-player-name'
  ].join(',');

  var origTextMap = new WeakMap();
  var lastAppliedTextMap = new WeakMap();
  var origAttrMap = new WeakMap();
  var lastAppliedAttrMap = new WeakMap();
  var origHtmlMap = new WeakMap();
  var lastAppliedHtmlMap = new WeakMap();
  var htmlManagedElements = new WeakSet();
  var templateSlotStore = new WeakMap();
  var origDocTitle = null;
  var lastAppliedDocTitle = null;
  var isApplying = false;

  function isProtectedNode(node) {
    if (!node) return true;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    var tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'TEXTAREA') return true;
    if (el.closest && el.closest(PROTECTED_SELECTOR)) return true;
    return false;
  }

  function isSafeStaticProseElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName;
    if (tag !== 'P' && tag !== 'LI' && tag !== 'DIV' && tag !== 'TD' && tag !== 'TH' && tag !== 'SPAN' && tag !== 'H1' && tag !== 'H2' && tag !== 'H3' && tag !== 'H4' && tag !== 'LABEL') return false;
    if (el.querySelector('button,input,select,textarea,img,svg,canvas,[id]')) return false;
    var children = el.children;
    if (!children || children.length === 0) return false;
    for (var i = 0; i < children.length; i++) {
      var ct = children[i].tagName;
      if (ct !== 'STRONG' && ct !== 'B' && ct !== 'EM' && ct !== 'I' && ct !== 'U' && ct !== 'CODE' && ct !== 'BR' && ct !== 'A' && ct !== 'SPAN') {
        return false;
      }
    }
    return true;
  }

  function processTemplateBlocks(root, lang) {
    TEMPLATE_SPECS.forEach(function (spec) {
      var target = document.getElementById(spec.matchId);
      if (!target) return;
      var host = target.closest(spec.parentSelector);
      if (!host || (root !== document && !root.contains(host))) return;

      var stored = templateSlotStore.get(host);
      if (!stored) {
        var slots = Object.create(null);
        var idEls = host.querySelectorAll('[id]');
        for (var i = 0; i < idEls.length; i++) {
          slots[idEls[i].id] = idEls[i];
        }
        var initialNodes = Array.prototype.slice.call(host.childNodes);
        stored = { slots: slots, initialNodes: initialNodes };
        templateSlotStore.set(host, stored);
      }

      if (lang === 'id') {
        host.textContent = '';
        stored.initialNodes.forEach(function (n) {
          host.appendChild(n);
        });
        return;
      }

      var parts = spec.build(lang, stored.slots);
      if (!parts) return;
      host.textContent = '';
      parts.forEach(function (part) {
        if (typeof part === 'string') {
          host.appendChild(document.createTextNode(part));
        } else if (part && part.nodeType) {
          host.appendChild(part);
        }
      });
    });
  }

  function processHtmlBlocks(root, lang) {
    if (!root || !root.querySelectorAll) return;
    var candidates = root.querySelectorAll('p, li, div, td, th, span, h1, h2, h3, h4, label');
    var col = LANG_COL[lang];
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (isProtectedNode(el)) continue;
      if (!isSafeStaticProseElement(el)) continue;

      var curHtml = el.innerHTML;
      var origHtml = origHtmlMap.get(el);
      var lastHtml = lastAppliedHtmlMap.get(el);
      if (origHtml === undefined || (lastHtml !== undefined && normalizeHtmlKey(curHtml) !== normalizeHtmlKey(lastHtml))) {
        origHtml = curHtml;
        origHtmlMap.set(el, origHtml);
      }

      var norm = normalizeHtmlKey(origHtml);
      var row = HTML_MAP[norm];
      if (!row) continue;

      htmlManagedElements.add(el);
      var nextHtml = row[col];
      if (nextHtml && normalizeHtmlKey(curHtml) !== normalizeHtmlKey(nextHtml)) {
        el.innerHTML = nextHtml;
        lastAppliedHtmlMap.set(el, el.innerHTML);
      } else if (lastHtml === undefined) {
        lastAppliedHtmlMap.set(el, curHtml);
      }
    }
  }

  function hasHtmlManagedAncestor(node, root) {
    var p = node.parentElement;
    while (p && p !== root) {
      if (htmlManagedElements.has(p)) return true;
      p = p.parentElement;
    }
    return false;
  }

  function processTextNodes(root, lang) {
    var doc = root.ownerDocument || document;
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      if (isProtectedNode(node)) continue;
      if (hasHtmlManagedAncestor(node, root)) continue;
      var cur = node.nodeValue;
      if (!cur || !cur.trim()) continue;

      var orig = origTextMap.get(node);
      if (orig === undefined || (lastAppliedTextMap.get(node) !== undefined && cur !== lastAppliedTextMap.get(node))) {
        orig = cur;
        origTextMap.set(node, orig);
      }

      var translated = translateString(orig, lang);
      if (cur !== translated) {
        node.nodeValue = translated;
        lastAppliedTextMap.set(node, node.nodeValue);
      }
    }
  }

  var ATTR_NAMES = ['placeholder', 'title', 'aria-label'];

  function processAttributes(root, lang) {
    if (!root || !root.querySelectorAll) return;
    var els = root.querySelectorAll('[placeholder],[title],[aria-label]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (isProtectedNode(el)) continue;
      var origObj = origAttrMap.get(el);
      var lastObj = lastAppliedAttrMap.get(el);
      if (!origObj) {
        origObj = {};
        origAttrMap.set(el, origObj);
      }
      if (!lastObj) {
        lastObj = {};
        lastAppliedAttrMap.set(el, lastObj);
      }

      for (var j = 0; j < ATTR_NAMES.length; j++) {
        var attr = ATTR_NAMES[j];
        if (!el.hasAttribute(attr)) continue;
        var cur = el.getAttribute(attr);
        if (!cur || !cur.trim()) continue;
        if (origObj[attr] === undefined || (lastObj[attr] !== undefined && cur !== lastObj[attr])) {
          origObj[attr] = cur;
        }
        var next = translateString(origObj[attr], lang);
        if (cur !== next) {
          lastObj[attr] = next;
          el.setAttribute(attr, next);
        }
      }
    }
  }

  function processDocumentTitle(lang) {
    if (!document || !document.title) return;
    var cur = document.title;
    if (origDocTitle === null || (lastAppliedDocTitle !== null && cur !== lastAppliedDocTitle)) {
      origDocTitle = cur;
    }
    var next = translateString(origDocTitle, lang);
    if (cur !== next) {
      lastAppliedDocTitle = next;
      document.title = next;
    }
    var cfg = SUPPORTED_LANGS[lang];
    if (cfg && document.documentElement) {
      document.documentElement.setAttribute('lang', cfg.htmlLang);
    }
  }

  function applyTranslations(root) {
    if (isApplying) return;
    isApplying = true;
    try {
      var target = root || document.body;
      processDocumentTitle(currentLang);
      if (target) {
        processTemplateBlocks(target, currentLang);
        processHtmlBlocks(target, currentLang);
        processTextNodes(target, currentLang);
        processAttributes(target, currentLang);
      }
      updateSwitcherUI();
    } finally {
      isApplying = false;
    }
  }

  function createSwitcherElement(asListItem) {
    var wrapper = document.createElement(asListItem ? 'li' : 'div');
    wrapper.className = asListItem ? 'lang-switcher-wrap lang-switcher-nav-item' : 'lang-switcher-wrap';
    wrapper.setAttribute('data-i18n-ignore', 'true');

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-switcher-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Select Language');

    var flagSpan = document.createElement('span');
    flagSpan.className = 'lang-switcher-flag';

    var codeSpan = document.createElement('span');
    codeSpan.className = 'lang-switcher-code';

    var caretSpan = document.createElement('span');
    caretSpan.className = 'lang-switcher-caret';
    caretSpan.textContent = '▾';

    btn.appendChild(flagSpan);
    btn.appendChild(codeSpan);
    btn.appendChild(caretSpan);

    var menu = document.createElement('div');
    menu.className = 'lang-switcher-menu';
    menu.setAttribute('role', 'listbox');

    LANG_ORDER.forEach(function (langId) {
      var item = SUPPORTED_LANGS[langId];
      var opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'lang-switcher-option';
      opt.setAttribute('role', 'option');
      opt.setAttribute('data-lang', langId);

      var oFlag = document.createElement('span');
      oFlag.className = 'lang-opt-flag';
      oFlag.textContent = item.flag;

      var oLabel = document.createElement('span');
      oLabel.className = 'lang-opt-label';
      oLabel.textContent = item.name + ' (' + item.code + ')';

      var oCheck = document.createElement('span');
      oCheck.className = 'lang-opt-check';
      oCheck.textContent = '✓';

      opt.appendChild(oFlag);
      opt.appendChild(oLabel);
      opt.appendChild(oCheck);

      opt.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setLang(langId);
        closeAllMenus();
      });

      menu.appendChild(opt);
    });

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var willOpen = !wrapper.classList.contains('open');
      closeAllMenus();
      if (willOpen) {
        wrapper.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });

    wrapper.appendChild(btn);
    wrapper.appendChild(menu);
    return wrapper;
  }

  function closeAllMenus() {
    var openWraps = document.querySelectorAll('.lang-switcher-wrap.open');
    for (var i = 0; i < openWraps.length; i++) {
      openWraps[i].classList.remove('open');
      var b = openWraps[i].querySelector('.lang-switcher-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    }
  }

  function updateSwitcherUI() {
    var cfg = SUPPORTED_LANGS[currentLang] || SUPPORTED_LANGS.en;
    var wraps = document.querySelectorAll('.lang-switcher-wrap');
    for (var i = 0; i < wraps.length; i++) {
      var flagEl = wraps[i].querySelector('.lang-switcher-flag');
      var codeEl = wraps[i].querySelector('.lang-switcher-code');
      if (flagEl) flagEl.textContent = cfg.flag;
      if (codeEl) codeEl.textContent = cfg.code;

      var opts = wraps[i].querySelectorAll('.lang-switcher-option');
      for (var j = 0; j < opts.length; j++) {
        var isActive = opts[j].getAttribute('data-lang') === currentLang;
        opts[j].classList.toggle('active', isActive);
        opts[j].setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
    }
  }

  function mountLanguageSwitcher() {
    if (document.querySelector('.lang-switcher-wrap')) {
      updateSwitcherUI();
      return;
    }

    // 1. Dashboard / Admin topbar (.top-navbar > .navbar-right)
    var navRight = document.querySelector('.top-navbar .navbar-right');
    if (navRight) {
      navRight.appendChild(createSwitcherElement(false));
      updateSwitcherUI();
      return;
    }

    // 2. Landing page topbar (.navbar > .nav-links)
    var navLinks = document.querySelector('.navbar .nav-links');
    if (navLinks) {
      navLinks.appendChild(createSwitcherElement(true));
      updateSwitcherUI();
      return;
    }

    // 3. Legal / About pages (.legal-navbar > .legal-nav-links)
    var legalLinks = document.querySelector('.legal-navbar .legal-nav-links');
    if (legalLinks) {
      legalLinks.appendChild(createSwitcherElement(true));
      updateSwitcherUI();
      return;
    }
  }

  function setLang(langCode) {
    var next = SUPPORTED_LANGS[langCode] ? langCode : 'en';
    currentLang = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (_) {}
    applyTranslations(document.body);
    try {
      window.dispatchEvent(new CustomEvent('esportbos:lang-change', { detail: { lang: next } }));
    } catch (_) {}
  }

  function getLang() {
    return currentLang;
  }

  // Proxy alert / confirm so dynamic game dialog strings follow active language
  if (typeof window !== 'undefined') {
    var nativeAlert = window.alert;
    var nativeConfirm = window.confirm;
    if (typeof nativeAlert === 'function' && !nativeAlert.__esportbosWrapped) {
      window.alert = function (msg) {
        return nativeAlert.call(window, typeof msg === 'string' ? translateMultiLine(msg, currentLang) : msg);
      };
      window.alert.__esportbosWrapped = true;
    }
    if (typeof nativeConfirm === 'function' && !nativeConfirm.__esportbosWrapped) {
      window.confirm = function (msg) {
        return nativeConfirm.call(window, typeof msg === 'string' ? translateMultiLine(msg, currentLang) : msg);
      };
      window.confirm.__esportbosWrapped = true;
    }
  }

  function translateMultiLine(msg, lang) {
    return String(msg)
      .split('\n')
      .map(function (line) { return translateString(line, lang); })
      .join('\n');
  }

  var observer = null;
  var scheduledRaf = null;

  function scheduleReapply() {
    if (scheduledRaf || isApplying) return;
    scheduledRaf = window.requestAnimationFrame(function () {
      scheduledRaf = null;
      applyTranslations(document.body);
    });
  }

  function startObserver() {
    if (observer || !document.body || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(function (mutations) {
      if (isApplying) return;
      for (var i = 0; i < mutations.length; i++) {
        var mut = mutations[i];
        var target = mut.target;
        if (!isProtectedNode(target)) {
          scheduleReapply();
          return;
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label']
    });
  }

  function init() {
    mountLanguageSwitcher();
    applyTranslations(document.body);
    startObserver();
  }

  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest || !e.target.closest('.lang-switcher-wrap')) {
      closeAllMenus();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllMenus();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Re-apply after module scripts settle
  window.addEventListener('load', function () {
    mountLanguageSwitcher();
    applyTranslations(document.body);
  });

  window.EsportBosI18n = {
    STORAGE_KEY: STORAGE_KEY,
    LANGUAGES: SUPPORTED_LANGS,
    getLang: getLang,
    setLang: setLang,
    detectInitialLang: detectInitialLang,
    t: function (text) {
      return translateString(String(text || ''), currentLang);
    },
    applyTranslations: function () {
      applyTranslations(document.body);
    }
  };
})();
