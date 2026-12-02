</div></main></div></div>
<!-- Skrip interaksi sederhana untuk pencarian, filter bulan, dan modal bukti. -->
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script>
// Pencarian di topbar: menyaring baris tabel yang tampil (hanya tampilan).
document.getElementById('cariGlobal').addEventListener('input', function () {
  document.querySelectorAll('tbody tr').forEach(t => t.hidden = !t.textContent.toLowerCase().includes(this.value.toLowerCase()));
});
const menuToggle = document.getElementById('adminMenuToggle');
const menuOverlay = document.getElementById('adminMenuOverlay');
const adminSidebar = document.getElementById('adminSidebar');
function setAdminMenuOpen(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  menuToggle.querySelector('i').className = open ? 'bi bi-x-lg' : 'bi bi-list';
  adminSidebar.classList.toggle('is-open', open);
  adminSidebar.inert = window.innerWidth <= 768 && !open;
  menuOverlay.hidden = !open;
  document.body.classList.toggle('admin-menu-open', open);
}
setAdminMenuOpen(false);
menuToggle.addEventListener('click', () => {
  setAdminMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
});
menuOverlay.addEventListener('click', () => {
  setAdminMenuOpen(false);
  menuToggle.focus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setAdminMenuOpen(false);
    menuToggle.focus();
  }
});
window.addEventListener('resize', () => {
  if (window.innerWidth > 768) setAdminMenuOpen(false);
});
// Filter bulan (halaman Penjualan).
const fb = document.getElementById('filterBulan');
if (fb) fb.addEventListener('change', () => document.querySelectorAll('tbody tr[data-bulan]').forEach(t => t.hidden = fb.value && t.dataset.bulan !== fb.value));
// Modal bukti pembayaran.
document.querySelectorAll('.bukti').forEach(b => b.onclick = () => { document.getElementById('mi').src = b.dataset.src; new bootstrap.Modal('#mb').show(); });
</script>
<?= $js ?? '' ?>
</body></html>