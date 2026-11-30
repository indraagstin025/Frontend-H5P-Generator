interface HomeTopbarProps {
  displayName: string;
  tab: 'dashboard' | 'materi' | 'template' | 'template-saya';
}

export function HomeTopbar({
  displayName,
  tab,
}: HomeTopbarProps) {
  return (
    <header className="db-topbar">
      <div className="db-topbar-title">
        {tab === 'dashboard' && <span className="db-intro-eyebrow">Ruang untuk ide Anda</span>}
        <h1>{tab === 'dashboard' ? (displayName ? `Selamat datang, ${displayName}.` : 'Selamat datang.') : tab === 'template' ? 'Template bersama' : tab === 'template-saya' ? 'Template Saya' : 'Materi Pembelajaran Saya'}</h1>
        <p>
          {tab === 'dashboard'
            ? 'Buat materi baru atau lanjutkan materi yang sudah Anda kerjakan.'
            : tab === 'template' ? 'Temukan dan bagikan template pembelajaran dengan pengguna lain.' : tab === 'template-saya' ? 'Lihat template yang Anda unggah.' : 'Kelola, cari materi tersimpan, gandakan, atau buka kembali berkas .h5p'}
        </p>
      </div>

      <div className="db-tools">
        <span className="db-avatar" title="Akun Pemateri" aria-hidden="true">
          P
        </span>
      </div>
    </header>
  );
}
