<?php
// Layout bersama versi admin contoh: siapkan menu, sidebar, topbar, dan data dummy.
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/data_dummy.php';
$menu = [
    'index' => ['house-door', 'Dashboard'],
    'produk' => ['tag', 'Produk'],
    'penjualan' => ['cash-stack', 'Penjualan'],
    'laporan' => ['envelope', 'Laporan'],
];
?><!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Admin KU-KISS</title>
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap" rel="stylesheet">
<link href="../css/style.css?v=responsive-admin-menu-20261202a" rel="stylesheet">
<style>@media print{.side,.topbar,.no-print,.admin-overlay{display:none!important}}</style></head><body>
<div class="admin-shell"><button class="admin-overlay" id="adminMenuOverlay" type="button" aria-label="Tutup menu" hidden></button>
<aside class="side" id="adminSidebar" aria-label="Navigasi admin"><div class="side-brand">Admin KU-KISS</div>
<?php foreach ($menu as $file => [$ikon, $teks]): ?><a class="<?= ($aktif ?? '') === $file
    ? 'on'
    : '' ?>" href="<?= $file ?>.php"><i class="bi bi-<?= $ikon ?> me-2"></i><?= $teks ?></a><?php endforeach; ?>
<a class="out mt-auto py-3" href="login.php">Logout</a></aside>
<div class="admin-main"><div class="topbar no-print">
<button class="admin-menu-toggle" id="adminMenuToggle" type="button" aria-label="Buka menu" aria-controls="adminSidebar" aria-expanded="false"><i class="bi bi-list" aria-hidden="true"></i></button>
<div class="search m-0"><i class="bi bi-search"></i><input id="cariGlobal" placeholder="Cari Disini"></div>
<span class="small">Hi, Selamat Datang Admin</span></div>
<main class="admin-content"><div class="box3d admin-card">