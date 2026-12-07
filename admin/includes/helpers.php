<?php
// Helper presentasi untuk halaman admin contoh; tidak mengakses database/session.
// Escape nilai dinamis sebelum ditampilkan sebagai teks HTML.
function e($s)
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

// Format nominal dalam rupiah Indonesia.
function rp($n)
{
    return 'Rp ' . number_format((float) $n, 0, ',', '.') . ',00';
}

// Mengubah format tahun-bulan dari data menjadi label yang mudah dibaca.
function bulan_label($ym)
{
    $b = [
        'Januari',
        'Februari',
        'Maret',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Agustus',
        'September',
        'Oktober',
        'November',
        'Desember',
    ];
    [$y, $m] = explode('-', $ym);
    return $b[(int) $m - 1] . ' ' . $y;
}
// Tombol edit tabel.
function aksi($editUrl)
{
    return '<a class="btn btn-sm btn-outline-primary" href="' .
        e($editUrl) .
        '" title="Edit"><i class="bi bi-pencil me-1"></i>Edit</a>';
}
