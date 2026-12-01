import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface DocumentTableColumnConfig {
  id: string;
  label: string;
  enabled: boolean;
  is_custom?: boolean;
}

export interface DocumentSignatureConfig {
  id: string;
  role_type?: 'kaprodi' | 'dekan' | 'advisor_1' | 'advisor_2' | 'dpa' | 'student' | 'custom';
  role_label: string;
  enabled: boolean;
  use_digital_signature: boolean; // true = pakai signature_url / paraf_url; false = ruang kosong tanda tangan basah
  signer_status?: 'menyetujui' | 'mengetahui' | 'pemohon';
  custom_name?: string;
  custom_id_number?: string; // NIDN / NUPTK / NIM
}

export interface DocumentStudentBioFieldConfig {
  key: string;        // Variable key in database, e.g. 'nama_mahasiswa', 'nim', 'program_studi', 'judul_tugas_akhir'
  label: string;      // Label displayed, e.g. 'Nama Mahasiswa', 'NIM'
}

export type DocumentQrPosition = 'inherit' | 'signature_side' | 'footer_left' | 'bottom_right';

export interface DocumentQrVerifyFieldsConfig {
  show_badge?: boolean;
  show_doc_number?: boolean;
  show_student_name?: boolean;
  show_student_nim?: boolean;
  show_student_prodi?: boolean;
  show_topic_title?: boolean;
  show_signers?: boolean;
  show_timestamps?: boolean;
  show_activity_summary?: boolean;
  show_legal_note?: boolean;
}

export interface DocumentQrCustomFieldConfig {
  id: string;
  label: string;
  value_template: string; // Dapat berisi variabel seperti {{tahun_akademik}} atau teks ringkas
}

export const QR_VERIFY_FIELD_DEFINITIONS: Array<{
  key: keyof DocumentQrVerifyFieldsConfig;
  globalKey: string;
  label: string;
  description: string;
}> = [
  { key: 'show_badge', globalKey: 'qr_verify_show_badge', label: 'Pita Status Keabsahan', description: 'Banner status DOKUMEN RESMI TERVERIFIKASI & SAH' },
  { key: 'show_doc_number', globalKey: 'qr_verify_show_doc_number', label: 'Nomor Registrasi / Kode Unik', description: 'Nomor surat atau kode registrasi dokumen' },
  { key: 'show_student_name', globalKey: 'qr_verify_show_student_name', label: 'Nama Mahasiswa', description: 'Tampilkan nama mahasiswa pemilik dokumen' },
  { key: 'show_student_nim', globalKey: 'qr_verify_show_student_nim', label: 'Nomor Induk Mahasiswa (NIM)', description: 'Tampilkan NIM mahasiswa' },
  { key: 'show_student_prodi', globalKey: 'qr_verify_show_student_prodi', label: 'Program Studi & Angkatan', description: 'Tampilkan program studi dokumen' },
  { key: 'show_topic_title', globalKey: 'qr_verify_show_topic_title', label: 'Judul Tugas Akhir / Topik', description: 'Judul proposal atau skripsi pada dokumen' },
  { key: 'show_signers', globalKey: 'qr_verify_show_signers', label: 'Pejabat Pengesah / Penguji', description: 'Daftar penandatangan & status persetujuan' },
  { key: 'show_timestamps', globalKey: 'qr_verify_show_timestamps', label: 'Waktu Persis Pengesahan', description: 'Tanggal & jam pengesahan digital pejabat' },
  { key: 'show_activity_summary', globalKey: 'qr_verify_show_activity_summary', label: 'Ringkasan Aktivitas / SKS', description: 'Jumlah sesi bimbingan atau beban SKS' },
  { key: 'show_legal_note', globalKey: 'qr_verify_show_legal_note', label: 'Klausul Landasan Hukum', description: 'Keterangan dasar hukum UU ITE pada layar scan' },
];

export const defaultStudentBioFields: DocumentStudentBioFieldConfig[] = [
  { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
  { key: 'nim', label: 'NIM' },
  { key: 'program_studi', label: 'Program Studi' },
  { key: 'tahun_angkatan', label: 'Tahun Masuk / Angkatan' },
];

export interface SingleDocumentTemplate {
  code: string;
  name: string;
  orientation?: 'portrait' | 'landscape'; // Orientasi format cetak dokumen (diatur oleh Admin)
  data_source_module?: string; // 'tugas_akhir' | 'akademik' | 'hasil_studi' | 'kurikulum' dll
  document_title: string;
  document_subtitle: string;
  show_kop: boolean;
  show_footer?: boolean; // Toggle footer resmi dokumen
  show_student_info: boolean;
  student_bio_fields?: DocumentStudentBioFieldConfig[]; // Konfigurasi item biodata yang dipilih dari database

  // Konfigurasi Barcode / QR Code Verifikasi Khusus Dokumen Ini
  show_qr_code?: boolean; // undefined: default false untuk berita_acara_sidang & jadwal_sidang_munaqosyah, true untuk lainnya
  qr_position?: DocumentQrPosition;
  qr_verify_mode?: 'global' | 'custom';
  qr_verify_fields?: DocumentQrVerifyFieldsConfig;
  qr_custom_fields?: DocumentQrCustomFieldConfig[];
  qr_custom_doc_title?: string;
  qr_custom_note?: string;

  // Pilihan Jenis Konten: 'all' (Teks & Tabel) | 'text_only' (Hanya Teks Editor) | 'table_only' (Hanya Tabel Builder)
  content_mode?: 'all' | 'text_only' | 'table_only';

  // Teks Narasi / Surat Keterangan (dengan variabel {{nama_mahasiswa}}, dll.)
  body_text_enabled?: boolean;
  body_text_template?: string;

  // Tabel Data Berulang
  table_enabled?: boolean;
  table_dataset_id?: string;
  columns: DocumentTableColumnConfig[];

  // Sub-Bab Catatan / Tata Tertib
  rules_note_enabled: boolean;
  rules_note_title: string;
  rules_note_text: string;

  // Pengesahan (Signatures)
  signatures: DocumentSignatureConfig[];
  show_signature_date?: boolean; // tampilkan kota & tanggal di atas kolom tanda tangan (default: true)
  date_source?: 'last_signature' | 'today'; // mekanisme tanggal: mengikuti pengesahan terakhir atau hari ini

  // Posisi Jarak Blok Tanda Tangan: 'normal' (~2.5 cm setelah konten) | 'compact' (~1.5 cm) | 'spacious' (~4 cm) | 'bottom' (dasar lembar)
  signature_spacing?: 'compact' | 'normal' | 'spacious' | 'bottom';
  // Tata letak pengesahan tunggal jika hanya ada 1 tanda tangan: 'left' | 'center' | 'right' (default: 'center')
  single_signature_align?: 'left' | 'center' | 'right';
  // Jenis Huruf Dokumen (misal: 'Times New Roman' | 'Arial' | 'Calibri' | 'inherit')
  font_family?: string;
  // Kustomisasi Margin Khusus Dokumen Ini (opsional override)
  custom_margins?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };

  // Tembusan (Carbon Copy / CC)
  copies_enabled?: boolean;
  copies_list?: string[];

  // Penempatan Tombol Cetak di Aplikasi
  placement_targets?: string[];

  // Peruntukan peran dokumen resmi di sistem
  document_role?:
    | 'kartu_bimbingan_ta'
    | 'surat_pengesahan_proposal'
    | 'surat_pengesahan_tugas_akhir'
    | 'krs'
    | 'kartu_bimbingan_dpa'
    | 'berita_acara_sempro'
    | 'berita_acara_sidang'
    | 'lembar_nilai_sempro'
    | 'lembar_nilai_sidang'
    | 'surat_tugas_sempro'
    | 'surat_tugas_sidang'
    | 'jadwal_sempro'
    | 'jadwal_sidang_munaqosyah'
    | 'custom';
}

export function getSignatureSpacingClass(spacing?: 'compact' | 'normal' | 'spacious' | 'bottom'): string {
  switch (spacing) {
    case 'compact':
      return 'mt-4 sm:mt-5';
    case 'spacious':
      return 'mt-12 sm:mt-16';
    case 'bottom':
      return 'mt-auto pt-6';
    case 'normal':
    default:
      return 'mt-8 sm:mt-10'; // ~2.5 cm mengalir wajar beberapa cm setelah konten terakhir
  }
}

/**
 * Menentukan apakah barcode/QR verifikasi aktif pada template dokumen ini.
 * Dokumen Berita Acara Munaqosyah & Jadwal Sidang Munaqosyah default nonaktif (false) sesuai format resmi PDF,
 * namun dapat diaktifkan sewaktu-waktu melalui pengaturan dokumen.
 */
export function isDocumentQrEnabled(template?: Partial<SingleDocumentTemplate> | null): boolean {
  if (!template) return true;
  if (template.show_qr_code !== undefined) {
    return Boolean(template.show_qr_code);
  }
  const code = template.document_role || template.code;
  if (code === 'berita_acara_sidang' || code === 'jadwal_sidang_munaqosyah' || code === 'jadwal_sempro') {
    return false;
  }
  return true;
}

/**
 * Menggabungkan pengaturan item verifikasi QR per-dokumen (jika mode 'custom') dengan pengaturan global.
 */
export function resolveEffectiveQrVerifyFields(
  template?: Partial<SingleDocumentTemplate> | null,
  docSettings?: Record<string, any> | null
): Required<DocumentQrVerifyFieldsConfig> {
  const useCustom = template?.qr_verify_mode === 'custom';
  const custom = template?.qr_verify_fields || {};
  const global = docSettings || {};

  const pick = (key: keyof DocumentQrVerifyFieldsConfig, globalKey: string): boolean => {
    if (useCustom && custom[key] !== undefined) {
      return custom[key] !== false;
    }
    return global[globalKey] !== false;
  };

  return {
    show_badge: pick('show_badge', 'qr_verify_show_badge'),
    show_doc_number: pick('show_doc_number', 'qr_verify_show_doc_number'),
    show_student_name: pick('show_student_name', 'qr_verify_show_student_name'),
    show_student_nim: pick('show_student_nim', 'qr_verify_show_student_nim'),
    show_student_prodi: pick('show_student_prodi', 'qr_verify_show_student_prodi'),
    show_topic_title: pick('show_topic_title', 'qr_verify_show_topic_title'),
    show_signers: pick('show_signers', 'qr_verify_show_signers'),
    show_timestamps: pick('show_timestamps', 'qr_verify_show_timestamps'),
    show_activity_summary: pick('show_activity_summary', 'qr_verify_show_activity_summary'),
    show_legal_note: pick('show_legal_note', 'qr_verify_show_legal_note'),
  };
}

export type AllDocumentTemplatesMap = Record<string, SingleDocumentTemplate>;

export const defaultDocumentTemplates: AllDocumentTemplatesMap = {
  kartu_bimbingan_ta: {
    code: 'kartu_bimbingan_ta',
    name: 'Kartu Bimbingan Tugas Akhir',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'KARTU KENDALI BIMBINGAN TUGAS AKHIR',
    document_subtitle: 'PROGRAM STUDI PENDIDIKAN BAHASA ARAB',
    show_kop: true,
    show_footer: true,
    show_student_info: true,
    student_bio_fields: [
      { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
      { key: 'nim', label: 'NIM' },
      { key: 'program_studi', label: 'Program Studi' },
      { key: 'tahun_angkatan', label: 'Tahun Masuk / Angkatan' },
    ],
    content_mode: 'all',
    body_text_enabled: false,
    body_text_template: 'Dengan ini menerangkan bahwa mahasiswa bernama {{nama_mahasiswa}} NIM {{nim}} telah melaksanakan kegiatan bimbingan skripsi dengan judul: "{{judul_tugas_akhir}}" di bawah bimbingan {{nama_pembimbing_1}}.',
    table_enabled: true,
    table_dataset_id: 'riwayat_bimbingan_ta',
    rules_note_enabled: true,
    rules_note_title: 'Ketentuan & Tata Tertib Bimbingan:',
    rules_note_text:
      '1. Mahasiswa wajib melakukan bimbingan secara berkala minimal 8 (delapan) kali sebelum mendaftar ujian sidang naskah skripsi.\n2. Mahasiswa wajib berbusana rapi, sopan, dan membawa kartu ini beserta catatan perbaikan pada setiap kali berkonsultasi.\n3. Lembar ini adalah bukti autentik kelayakan naskah untuk diajukan ke seminar hasil / sidang munaqasyah.',
    columns: [
      { id: 'no', label: 'No', enabled: true },
      { id: 'date', label: 'Hari / Tanggal', enabled: true },
      { id: 'topic', label: 'Bab / Pokok Bahasan', enabled: true },
      { id: 'notes', label: 'Catatan & Arahan Pembimbing', enabled: true },
      { id: 'advisor_name', label: 'Dosen Pembimbing', enabled: true },
      { id: 'paraf', label: 'Paraf / Validasi', enabled: true },
    ],
    signatures: [
      { id: 'student', role_label: 'Mahasiswa Bersangkutan', enabled: true, use_digital_signature: false, signer_status: 'pemohon' },
      { id: 'advisor_1', role_label: 'Dosen Pembimbing I', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
      { id: 'advisor_2', role_label: 'Dosen Pembimbing II', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
      { id: 'kaprodi', role_label: 'Ketua Program Studi', enabled: true, use_digital_signature: true, signer_status: 'mengetahui' },
    ],
    copies_enabled: false,
    copies_list: ['Dekan Fakultas Tarbiyah', 'Ketua Program Studi PBA', 'Arsip BAAK'],
    placement_targets: ['mahasiswa_tugas_akhir', 'dosen_bimbingan_ta', 'admin_tugas_akhir'],
    document_role: 'kartu_bimbingan_ta',
  },

  krs: {
    code: 'krs',
    name: 'Kartu Rencana Studi (KRS)',
    orientation: 'portrait',
    data_source_module: 'akademik',
    document_title: 'KARTU RENCANA STUDI (KRS)',
    document_subtitle: 'SEMESTER PERKULIAHAN AKTIF',
    show_kop: true,
    show_footer: true,
    show_student_info: true,
    student_bio_fields: [
      { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
      { key: 'nim', label: 'NIM' },
      { key: 'program_studi', label: 'Program Studi' },
      { key: 'tahun_angkatan', label: 'Tahun Masuk / Angkatan' },
    ],
    content_mode: 'all',
    body_text_enabled: false,
    body_text_template: 'Berdasarkan data akademik semester berjalan, mahasiswa {{nama_mahasiswa}} (NIM: {{nim}}) telah resmi mengontrak mata kuliah berikut dengan persetujuan Dosen Pembimbing Akademik.',
    table_enabled: true,
    table_dataset_id: 'daftar_mata_kuliah_krs',
    rules_note_enabled: true,
    rules_note_title: 'Ketentuan KRS:',
    rules_note_text:
      '1. Kartu Rencana Studi (KRS) ini merupakan bukti sah kontrak mata kuliah yang diambil mahasiswa pada semester bersangkutan.\n2. Mahasiswa wajib mematuhi seluruh beban studi yang tertera dan memenuhi batas minimal presensi kehadiran perkuliahan 75%.\n3. Dokumen ini sah setelah ditandatangani oleh Dosen Pembimbing Akademik (DPA).',
    columns: [
      { id: 'no', label: 'No', enabled: true },
      { id: 'code', label: 'Kode MK', enabled: true },
      { id: 'name', label: 'Nama Mata Kuliah', enabled: true },
      { id: 'sks', label: 'SKS', enabled: true },
      { id: 'class_group', label: 'Kelas / Rombel', enabled: true },
      { id: 'lecturer', label: 'Dosen Pengampu', enabled: true },
      { id: 'schedule', label: 'Jadwal Kuliah', enabled: false },
    ],
    signatures: [
      { id: 'student', role_label: 'Mahasiswa', enabled: true, use_digital_signature: false, signer_status: 'pemohon' },
      { id: 'dpa', role_label: 'Dosen Pembimbing Akademik (DPA)', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
      { id: 'kaprodi', role_label: 'Ketua Program Studi', enabled: true, use_digital_signature: true, signer_status: 'mengetahui' },
    ],
    copies_enabled: false,
    copies_list: ['Mahasiswa Bersangkutan', 'Dosen Pembimbing Akademik', 'Arsip BAAK'],
    placement_targets: ['mahasiswa_krs', 'dosen_perwalian_dpa', 'admin_akademik'],
  },

  kartu_bimbingan_dpa: {
    code: 'kartu_bimbingan_dpa',
    name: 'Kartu Bimbingan Akademik (DPA)',
    orientation: 'portrait',
    data_source_module: 'akademik',
    document_title: 'KARTU BIMBINGAN AKADEMIK MAHASISWA',
    document_subtitle: 'CATATAN KONSULTASI PERWALIAN STUDI',
    show_kop: true,
    show_footer: true,
    show_student_info: true,
    student_bio_fields: [
      { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
      { key: 'nim', label: 'NIM' },
      { key: 'program_studi', label: 'Program Studi' },
      { key: 'tahun_angkatan', label: 'Tahun Masuk / Angkatan' },
    ],
    content_mode: 'all',
    body_text_enabled: false,
    body_text_template: 'Lembar kartu perwalian akademik bagi mahasiswa {{nama_mahasiswa}} (NIM {{nim}}) bersama Dosen Pembimbing Akademik {{nama_dpa}}.',
    table_enabled: true,
    table_dataset_id: 'daftar_mata_kuliah_krs',
    rules_note_enabled: true,
    rules_note_title: 'Petunjuk Konsultasi Perwalian:',
    rules_note_text:
      '1. Konsultasi bimbingan akademik dengan DPA dilaksanakan minimal 3 (tiga) kali dalam setiap semester (Awal Semester, Tengah Semester, dan Akhir Semester).\n2. Membahas perkembangan capaian IPK, pemilihan rencana studi, kendala pembelajaran, dan penguatan karakter akademik.',
    columns: [
      { id: 'no', label: 'No', enabled: true },
      { id: 'date', label: 'Tanggal Konsultasi', enabled: true },
      { id: 'topic', label: 'Topik / Masalah Konsultasi', enabled: true },
      { id: 'media', label: 'Media Bimbingan', enabled: true },
      { id: 'advisor_feedback', label: 'Arahan & Saran DPA', enabled: true },
      { id: 'paraf', label: 'Paraf DPA', enabled: true },
    ],
    signatures: [
      { id: 'student', role_label: 'Mahasiswa', enabled: true, use_digital_signature: false, signer_status: 'pemohon' },
      { id: 'dpa', role_label: 'Dosen Pembimbing Akademik', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
    ],
    copies_enabled: false,
    copies_list: ['Ketua Program Studi', 'Arsip DPA'],
    placement_targets: ['mahasiswa_krs', 'dosen_perwalian_dpa'],
  },

  surat_pengesahan_proposal: {
    code: 'surat_pengesahan_proposal',
    name: 'Surat Pengesahan Proposal (Nota Dinas)',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'NOTA DINAS',
    document_subtitle: '',
    show_kop: false,
    show_footer: false,
    show_student_info: false,
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="display: flex; justify-content: flex-end; margin-bottom: 1.25rem; font-size: 13px;">
  <span>{{kota_institusi}}, {{tanggal_cetak}}</span>
</div>

<div style="margin-bottom: 1.5rem; line-height: 1.6; font-size: 13px;">
  <div>Lamp : -</div>
  <div>Hal : Proposal Skripsi Sdri. {{nama_mahasiswa}}</div>
</div>

<div style="margin-bottom: 1.5rem; line-height: 1.5; font-size: 13px;">
  <div>Kepada Yth.</div>
  <div style="font-weight: 700;">Ketua {{nama_kampus}}</div>
  <div>Di tempat</div>
</div>

<div style="margin-bottom: 1rem; font-style: italic; font-size: 13px;">
  Assalamu'alaikum Warahmatullahi Wabarakatuh
</div>

<div style="text-indent: 2.5rem; text-align: justify; margin-bottom: 1rem; line-height: 1.7; font-size: 13px;">
  Setelah membaca, meneliti, dan memberikan bimbingan, perbaikan dan penyempurnaan terhadap proposal skripsi saudari:
</div>

<table style="margin: 0.5rem 0 1rem 2.5rem; border-collapse: collapse; line-height: 1.8; font-size: 13px;">
  <tbody>
    <tr>
      <td style="width: 85px; vertical-align: top;">Nama</td>
      <td style="width: 15px; text-align: center; vertical-align: top;">:</td>
      <td style="font-weight: 600; vertical-align: top;">{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">NIM</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top;">{{nim}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">Prodi</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top;">{{program_studi}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">Judul</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top; font-style: italic;">"{{judul_tugas_akhir}}".</td>
    </tr>
  </tbody>
</table>

<div style="text-align: justify; margin-bottom: 1rem; line-height: 1.7; font-size: 13px;">
  Kami berpendapat bahwa proposal skripsi tersebut telah memenuhi syarat dan layak untuk diajukan dalam seminar proposal skripsi.
</div>

<div style="margin-top: 1rem; font-style: italic; font-size: 13px;">
  Wassalamu'alaikum Warahmatullahi Wabarakatuh
</div>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      {
        id: 'advisor_1',
        role_type: 'advisor_1',
        role_label: 'Dosen Pembimbing',
        enabled: true,
        use_digital_signature: true,
        signer_status: 'menyetujui',
      },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'dosen_bimbingan_ta', 'admin_tugas_akhir'],
    document_role: 'surat_pengesahan_proposal',
  },

  surat_pengesahan_tugas_akhir: {
    code: 'surat_pengesahan_tugas_akhir',
    name: 'Surat Pengesahan Tugas Akhir',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'NOTA DINAS',
    document_subtitle: '',
    show_kop: false,
    show_footer: false,
    show_student_info: false,
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="display: flex; justify-content: flex-end; margin-bottom: 1.25rem; font-size: 13px;">
  <span>{{kota_institusi}}, {{tanggal_cetak}}</span>
</div>

<div style="margin-bottom: 1.5rem; line-height: 1.6; font-size: 13px;">
  <div>Lamp : -</div>
  <div>Hal : Naskah Skripsi Sdri. {{nama_mahasiswa}}</div>
</div>

<div style="margin-bottom: 1.5rem; line-height: 1.5; font-size: 13px;">
  <div>Kepada Yth.</div>
  <div style="font-weight: 700;">Ketua {{nama_kampus}}</div>
  <div>Di tempat</div>
</div>

<div style="margin-bottom: 1rem; font-style: italic; font-size: 13px;">
  Assalamu'alaikum Warahmatullahi Wabarakatuh
</div>

<div style="text-indent: 2.5rem; text-align: justify; margin-bottom: 1rem; line-height: 1.7; font-size: 13px;">
  Setelah membaca, meneliti, dan memberikan bimbingan, perbaikan dan penyempurnaan terhadap naskah skripsi saudari:
</div>

<table style="margin: 0.5rem 0 1rem 2.5rem; border-collapse: collapse; line-height: 1.8; font-size: 13px;">
  <tbody>
    <tr>
      <td style="width: 85px; vertical-align: top;">Nama</td>
      <td style="width: 15px; text-align: center; vertical-align: top;">:</td>
      <td style="font-weight: 600; vertical-align: top;">{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">NIM</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top;">{{nim}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">Prodi</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top;">{{program_studi}}</td>
    </tr>
    <tr>
      <td style="vertical-align: top;">Judul</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="vertical-align: top; font-style: italic;">"{{judul_tugas_akhir}}".</td>
    </tr>
  </tbody>
</table>

<div style="text-align: justify; margin-bottom: 1rem; line-height: 1.7; font-size: 13px;">
  Kami berpendapat bahwa naskah skripsi tersebut telah memenuhi syarat dan layak untuk diajukan dalam sidang munaqasyah tugas akhir.
</div>

<div style="margin-top: 1rem; font-style: italic; font-size: 13px;">
  Wassalamu'alaikum Warahmatullahi Wabarakatuh
</div>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      {
        id: 'advisor_1',
        role_type: 'advisor_1',
        role_label: 'Dosen Pembimbing',
        enabled: true,
        use_digital_signature: true,
        signer_status: 'menyetujui',
      },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'dosen_bimbingan_ta', 'admin_tugas_akhir'],
    document_role: 'surat_pengesahan_tugas_akhir',
  },

  berita_acara_sempro: {
    code: 'berita_acara_sempro',
    name: 'Berita Acara Seminar Proposal',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'BERITA ACARA SEMINAR PROPOSAL TUGAS AKHIR',
    document_subtitle: 'Program Studi Pendidikan Bahasa Arab\nSekolah Tinggi Ilmu Tarbiyah Madani',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    student_bio_fields: [],
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="text-align: justify; line-height: 1.7; font-size: 13px; margin-bottom: 0.75rem;">
  Pada hari ini telah dilangsungkan Seminar Proposal Tugas Akhir Program Studi {{program_studi}} {{nama_kampus}} untuk mahasiswa tersebut di bawah ini:
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 0.75rem; font-size: 13px;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 2px 0;">Nama</td>
      <td style="width: 15px; text-align: center;">:</td>
      <td>{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0;">NIM</td>
      <td style="text-align: center;">:</td>
      <td>{{nim}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; vertical-align: top;">Judul Tugas Akhir</td>
      <td style="text-align: center; vertical-align: top;">:</td>
      <td style="text-transform: uppercase; line-height: 1.4; vertical-align: top;">{{judul_tugas_akhir}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0;">Dengan Nilai</td>
      <td style="text-align: center;">:</td>
      <td>{{nilai_sempro}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Yang <em>Insya Allah</em> akan dilaksanakan pada:
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 0.75rem; font-size: 13px;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 2px 0;">Tanggal</td>
      <td style="width: 15px; text-align: center;">:</td>
      <td>{{tanggal_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0;">Pukul</td>
      <td style="text-align: center;">:</td>
      <td>{{jam_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0;">Tempat</td>
      <td style="text-align: center;">:</td>
      <td>{{ruangan_ujian}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Dengan Tim Penguji Seminar Proposal Sebagai berikut:
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 1.5rem; font-size: 13px;" border="1">
  <thead>
    <tr style="background-color: #f8fafc;">
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 45px;">No</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center;">Nama</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 140px;">Jabatan</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 160px;">Tanda Tangan</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">1</td>
      <td style="border: 1px solid #1e293b; padding: 8px 12px;">{{nama_ketua_sidang}}</td>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">Ketua Sidang</td>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">
        <div style="height: 24px; border-bottom: 1px solid #1e293b; width: 85%; margin: 0 auto;"></div>
      </td>
    </tr>
    <tr>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">2</td>
      <td style="border: 1px solid #1e293b; padding: 8px 12px;">{{nama_penguji_1}}</td>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">Penguji</td>
      <td style="border: 1px solid #1e293b; padding: 8px; text-align: center;">
        <div style="height: 24px; border-bottom: 1px solid #1e293b; width: 85%; margin: 0 auto;"></div>
      </td>
    </tr>
  </tbody>
</table>

<table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 1.5rem;">
  <tbody>
    <tr>
      <td style="width: 50%; text-align: center; vertical-align: top;">
        <div>Penguji,</div>
        <div style="height: 50px;"></div>
        <div>(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</div>
      </td>
      <td style="width: 50%; text-align: center; vertical-align: top;">
        <div>{{kota_institusi}}, {{tanggal_ujian}}</div>
        <div style="margin-top: 2px;">Dosen Pembimbing,</div>
        <div style="height: 50px;"></div>
        <div>({{nama_pembimbing_1}})</div>
      </td>
    </tr>
  </tbody>
</table>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'normal',
    single_signature_align: 'center',
    font_family: 'Times New Roman',
    signatures: [],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'berita_acara_sempro',
  },

  berita_acara_sidang: {
    code: 'berita_acara_sidang',
    name: 'Berita Acara Munaqosyah Tugas Akhir',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'BERITA ACARA MUNAQOSYAH TUGAS AKHIR',
    document_subtitle: 'Program Studi {{program_studi}}\nSekolah Tinggi Ilmu Tarbiyah Madani',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    show_qr_code: false,
    qr_position: 'inherit',
    student_bio_fields: [],
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="text-align: justify; line-height: 1.65; font-size: 13px; margin-bottom: 0.75rem;">
  Pada hari ini telah dilangsungkan Sidang Munaqosyah Tugas Akhir Program Studi {{program_studi}} Sekolah Tinggi Ilmu Tarbiyah Madani untuk mahasiswa tersebut di bawah ini:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 0.75rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 145px; padding: 2px 0; border: none;">Nama</td>
      <td style="width: 15px; text-align: center; border: none;">:</td>
      <td style="border: none;">{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; border: none;">NIM</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{nim}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; vertical-align: top; border: none;">Judul Tugas Akhir</td>
      <td style="text-align: center; vertical-align: top; border: none;">:</td>
      <td style="line-height: 1.45; vertical-align: top; border: none;">{{judul_tugas_akhir}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; border: none;">Dengan Nilai</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{nilai_sidang}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Yang <em>Insya Allah</em> akan dilaksanakan pada:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 0.75rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 145px; padding: 2px 0; border: none;">Tanggal</td>
      <td style="width: 15px; text-align: center; border: none;">:</td>
      <td style="border: none;">{{tanggal_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; border: none;">Pukul</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{jam_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 2px 0; border: none;">Tempat</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{ruangan_ujian}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Dengan Tim Penguji Sidang Skripsi Sebagai berikut:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px; border: none;">
  <thead>
    <tr>
      <th style="border: none; padding: 6px; text-align: center; width: 45px; font-weight: 700;">No</th>
      <th style="border: none; padding: 6px 12px; text-align: center; font-weight: 700;">Nama</th>
      <th style="border: none; padding: 6px; text-align: center; width: 190px; font-weight: 700;">Tanda Tangan</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: middle;">1</td>
      <td style="border: none; padding: 10px 12px; vertical-align: middle;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span>{{nama_ketua_sidang}}</span>
          <span>(Ketua Sidang)</span>
        </div>
      </td>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: bottom;">
        <div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>
      </td>
    </tr>
    <tr>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: middle;">2</td>
      <td style="border: none; padding: 10px 12px; vertical-align: middle;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span>{{nama_penguji_1}}</span>
          <span>(Penguji 1)</span>
        </div>
      </td>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: bottom;">
        <div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>
      </td>
    </tr>
    <tr>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: middle;">3</td>
      <td style="border: none; padding: 10px 12px; vertical-align: middle;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span>{{nama_penguji_2}}</span>
          <span>(Penguji 2)</span>
        </div>
      </td>
      <td style="border: none; padding: 10px 6px; text-align: center; vertical-align: bottom;">
        <div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>
      </td>
    </tr>
  </tbody>
</table>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 1.5rem; border: none;">
  <tbody>
    <tr>
      <td style="width: 50%; text-align: center; vertical-align: top; border: none;">
        <div>&nbsp;</div>
        <div style="margin-top: 2px;">Penguji 1,</div>
        <div style="height: 55px;"></div>
        <div>(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</div>
      </td>
      <td style="width: 50%; text-align: center; vertical-align: top; border: none;">
        <div>{{kota_institusi}}, {{tanggal_ujian}}</div>
        <div style="margin-top: 2px;">Penguji 2,</div>
        <div style="height: 55px;"></div>
        <div>(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</div>
      </td>
    </tr>
  </tbody>
</table>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'normal',
    single_signature_align: 'center',
    font_family: 'Times New Roman',
    signatures: [],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'berita_acara_sidang',
  },

  lembar_nilai_sempro: {
    code: 'lembar_nilai_sempro',
    name: 'Format Penilaian Seminar Proposal',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'FORMAT PENILAIAN',
    document_subtitle: '',
    show_kop: true,
    show_footer: true,
    show_student_info: true,
    student_bio_fields: [
      { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
      { key: 'nim', label: 'NIM' },
      { key: 'judul_tugas_akhir', label: 'Judul Tugas Akhir' },
    ],
    content_mode: 'all',
    body_text_enabled: false,
    table_enabled: true,
    table_dataset_id: 'rubrik_penilaian_ta',
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [
      { id: 'no', label: 'No', enabled: true },
      { id: 'kriteria_penilaian', label: 'Kriteria Penilaian', enabled: true },
      { id: 'bobot', label: 'Bobot', enabled: true },
      { id: 'nilai', label: 'Nilai', enabled: true },
    ],
    show_signature_date: true,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      { id: 'examiner', role_label: 'Penguji', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'lembar_nilai_sempro',
  },

  lembar_nilai_sidang: {
    code: 'lembar_nilai_sidang',
    name: 'Format Penilaian Sidang Tugas Akhir',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'FORMAT PENILAIAN',
    document_subtitle: '',
    show_kop: true,
    show_footer: true,
    show_student_info: true,
    student_bio_fields: [
      { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
      { key: 'nim', label: 'NIM' },
      { key: 'judul_tugas_akhir', label: 'Judul Tugas Akhir' },
    ],
    content_mode: 'all',
    body_text_enabled: false,
    table_enabled: true,
    table_dataset_id: 'rubrik_penilaian_ta',
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [
      { id: 'no', label: 'NO', enabled: true },
      { id: 'komponen_penilaian', label: 'KOMPONEN PENILAIAN', enabled: true },
      { id: 'nilai_angka', label: 'NILAI ANGKA', enabled: true },
    ],
    show_signature_date: true,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      { id: 'examiner', role_label: 'Penguji 2', enabled: true, use_digital_signature: true, signer_status: 'menyetujui' },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'lembar_nilai_sidang',
  },

  surat_tugas_sempro: {
    code: 'surat_tugas_sempro',
    name: 'Surat Tugas Menguji Seminar Proposal',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'SURAT TUGAS MENGUJI SEMINAR PROPOSAL TUGAS AKHIR',
    document_subtitle: 'Nomor: {{nomor_surat}}',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="margin-bottom: 0.75rem; font-size: 13px;">
  Kaprodi {{program_studi}}, menugaskan saudara:
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px;" border="1">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 45px;">No</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center;">Nama</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 165px;">Tugas</th>
    </tr>
  </thead>
  <tbody>
    {{tabel_penugasan_penguji}}
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Sebagai Dewan Penguji Seminar Proposal Saudara/i:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 3px 0; vertical-align: top; border: none;">Nama</td>
      <td style="width: 15px; text-align: center; vertical-align: top; border: none;">:</td>
      <td style="vertical-align: top; border: none;">{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; vertical-align: top; border: none;">NIM</td>
      <td style="text-align: center; vertical-align: top; border: none;">:</td>
      <td style="vertical-align: top; border: none;">{{nim}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; vertical-align: top; border: none;">Judul Tugas Akhir</td>
      <td style="text-align: center; vertical-align: top; border: none;">:</td>
      <td style="line-height: 1.5; vertical-align: top; border: none;">{{judul_tugas_akhir}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Yang insya Allah akan dilaksanakan pada:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 3px 0; border: none;">Tanggal</td>
      <td style="width: 15px; text-align: center; border: none;">:</td>
      <td style="border: none;">{{tanggal_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; border: none;">Pukul</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{jam_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; border: none;">Tempat</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{ruangan_ujian}}</td>
    </tr>
  </tbody>
</table>

<div style="text-align: justify; line-height: 1.6; font-size: 13px; margin-bottom: 1rem;">
  Demikian surat tugas ini disampaikan untuk dilaksanakan sebagaimana mestinya.
</div>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: true,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      { id: 'kaprodi', role_label: 'Kaprodi {{program_studi}}', enabled: true, use_digital_signature: true },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'surat_tugas_sempro',
  },

  surat_tugas_sidang: {
    code: 'surat_tugas_sidang',
    name: 'Surat Tugas Menguji Munaqosyah',
    orientation: 'portrait',
    data_source_module: 'tugas_akhir',
    document_title: 'SURAT TUGAS MENGUJI MUNAQOSYAH TUGAS AKHIR',
    document_subtitle: 'Nomor: {{nomor_surat}}',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="margin-bottom: 0.75rem; font-size: 13px;">
  Kaprodi {{program_studi}}, menugaskan saudara:
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px;" border="1">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 45px;">No</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center;">Nama</th>
      <th style="border: 1px solid #1e293b; padding: 6px; text-align: center; width: 170px;">Tugas</th>
    </tr>
  </thead>
  <tbody>
    {{tabel_penugasan_penguji}}
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Sebagai Dewan Penguji Sidang Munaqosyah Saudara/i:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 3px 0; vertical-align: top; border: none;">Nama</td>
      <td style="width: 15px; text-align: center; vertical-align: top; border: none;">:</td>
      <td style="vertical-align: top; border: none;">{{nama_mahasiswa}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; vertical-align: top; border: none;">NIM</td>
      <td style="text-align: center; vertical-align: top; border: none;">:</td>
      <td style="vertical-align: top; border: none;">{{nim}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; vertical-align: top; border: none;">Judul Tugas Akhir</td>
      <td style="text-align: center; vertical-align: top; border: none;">:</td>
      <td style="line-height: 1.5; vertical-align: top; border: none;">{{judul_tugas_akhir}}</td>
    </tr>
  </tbody>
</table>

<div style="margin-bottom: 0.5rem; font-size: 13px;">
  Yang <em>insya Allah</em> akan dilaksanakan pada:
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 13px; border: none;">
  <tbody>
    <tr>
      <td style="width: 140px; padding: 3px 0; border: none;">Tanggal</td>
      <td style="width: 15px; text-align: center; border: none;">:</td>
      <td style="border: none;">{{tanggal_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; border: none;">Pukul</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{jam_ujian}}</td>
    </tr>
    <tr>
      <td style="padding: 3px 0; border: none;">Tempat</td>
      <td style="text-align: center; border: none;">:</td>
      <td style="border: none;">{{ruangan_ujian}}</td>
    </tr>
  </tbody>
</table>

<div style="text-align: justify; line-height: 1.6; font-size: 13px; margin-bottom: 1rem;">
  Demikian surat tugas ini disampaikan untuk dilaksanakan sebagaimana mestinya.
</div>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: true,
    signature_spacing: 'normal',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [
      { id: 'kaprodi', role_label: 'Kaprodi {{program_studi}}', enabled: true, use_digital_signature: true },
    ],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'surat_tugas_sidang',
  },

  jadwal_sempro: {
    code: 'jadwal_sempro',
    name: 'Jadwal Seminar Proposal',
    orientation: 'landscape',
    data_source_module: 'tugas_akhir',
    document_title: 'JADWAL SEMINAR PROPOSAL TUGAS AKHIR',
    document_subtitle: 'SEKOLAH TINGGI ILMU TARBIYAH MADANI YOGYAKARTA\nTAHUN AKADEMIK {{tahun_akademik}}',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    show_qr_code: false,
    qr_position: 'footer_left',
    student_bio_fields: [],
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="font-size: 12px; line-height: 1.45; margin-bottom: 0.6rem;">
  <div>Kepada Yth.</div>
  <div>{{daftar_kepada_yth}}</div>
  <div>Ditempat.</div>
</div>

<div style="font-size: 12px; line-height: 1.45; margin-bottom: 0.5rem;">
  <div><strong>REVISI: {{status_revisi}}</strong></div>
  <div>NB: Jadwal <span style="text-decoration: underline; font-weight: 600;">Dapat Berubah</span> Sewaktu-Waktu Menyesuaikan Dengan Dosen Penguji &amp; Dosen Pembimbing Masing-Masing</div>
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 0.85rem; font-size: 11px;" border="1">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; width: 28px;">No</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 88px;">Tanggal</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 76px; white-space: nowrap;">Waktu</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 78px;">Tempat</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 82px; white-space: nowrap;">NIM</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 115px;">Mahasiswa/i</th>
      <th style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center;">Judul Tugas Akhir</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 165px;">Penguji</th>
    </tr>
  </thead>
  <tbody>
    {{tabel_jadwal_sempro}}
  </tbody>
</table>

<div style="font-size: 11.5px; font-weight: 600; margin-bottom: 0.35rem;">
  Tata Tertib Seminar Proposal Tugas Akhir
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; font-size: 11px; line-height: 1.45; margin-bottom: 0.85rem; border: none;">
  <tbody>
    <tr>
      <td style="width: 50%; vertical-align: top; padding-right: 14px; border: none;">
        <table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; border: none;">
          <tbody>
            <tr>
              <td style="width: 18px; vertical-align: top; padding: 1px 0; border: none;">1.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Pembimbing dan Penguji datang sesuai dengan waktu yang ditentukan</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">2.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Peserta ujian datang 10 menit sebelum ujian dimulai</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">3.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Ujian dipimpin oleh Dosen Pembimbing</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">4.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Peserta ujian berpakaian rapi dan sopan</td>
            </tr>
          </tbody>
        </table>
      </td>
      <td style="width: 50%; vertical-align: top; padding-left: 10px; border: none;">
        <table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; border: none;">
          <tbody>
            <tr>
              <td style="width: 18px; vertical-align: top; padding: 1px 0; border: none;">5.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Mahasiswa/I yang hadir berpakaian rapi dan sopan</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">6.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Mahasiswa/I yang hadir tidak keluar masuk ruang ujian</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">7.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Mahasiswa/I yang hadir tenang selama ujian berlangsung</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">8.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Hal-hal yang belum diatur akan dilengkapi kemudian, dan bila ada kekeliruan akan diperbaiki sebagaimana mestinya</td>
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 0.75rem; border: none;">
  <tbody>
    <tr>
      <td style="width: 55%; border: none;">&nbsp;</td>
      <td style="width: 45%; text-align: center; font-weight: 700; text-transform: uppercase; border: none;">
        TIM PANITIA MUNAQOSYAH
      </td>
    </tr>
  </tbody>
</table>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'compact',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'jadwal_sempro',
  },

  jadwal_sidang_munaqosyah: {
    code: 'jadwal_sidang_munaqosyah',
    name: 'Jadwal Sidang Munaqosyah',
    orientation: 'landscape',
    data_source_module: 'tugas_akhir',
    document_title: 'JADWAL SIDANG MUNAQOSYAH TUGAS AKHIR',
    document_subtitle: 'SEKOLAH TINGGI ILMU TARBIYAH MADANI YOGYAKARTA\nTAHUN AKADEMIK {{tahun_akademik}}',
    show_kop: true,
    show_footer: true,
    show_student_info: false,
    show_qr_code: false,
    qr_position: 'footer_left',
    student_bio_fields: [],
    content_mode: 'text_only',
    body_text_enabled: true,
    body_text_template: `<div style="font-size: 12px; line-height: 1.45; margin-bottom: 0.6rem;">
  <div>Kepada Yth.</div>
  <div>{{daftar_kepada_yth}}</div>
  <div>Ditempat.</div>
</div>

<div style="font-size: 12px; line-height: 1.45; margin-bottom: 0.5rem;">
  <div><strong>REVISI: {{status_revisi}}</strong></div>
  <div>NB: Jadwal <strong>Dapat Berubah</strong> Sewaktu-Waktu Menyesuaikan Dengan Dosen Penguji &amp; Dosen Pembimbing Masing-Masing</div>
</div>

<table style="width: 100%; border-collapse: collapse; margin-bottom: 0.85rem; font-size: 11px;" border="1">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; width: 28px;">No</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 88px;">Tanggal</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 76px; white-space: nowrap;">Waktu</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 78px;">Tempat</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 82px; white-space: nowrap;">NIM</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 112px;">Mahasiswa/i</th>
      <th style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center;">Judul Tugas Akhir</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 96px;">Penguji I</th>
      <th style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; width: 106px;">Penguji II</th>
    </tr>
  </thead>
  <tbody>
    {{tabel_jadwal_sidang}}
  </tbody>
</table>

<div style="font-size: 11.5px; font-weight: 600; margin-bottom: 0.35rem;">
  Tata Tertib Ujian Munaqosyah Tugas Akhir
</div>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; font-size: 11px; line-height: 1.45; margin-bottom: 0.85rem; border: none;">
  <tbody>
    <tr>
      <td style="width: 50%; vertical-align: top; padding-right: 14px; border: none;">
        <table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; border: none;">
          <tbody>
            <tr>
              <td style="width: 18px; vertical-align: top; padding: 1px 0; border: none;">1.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Pembimbing dan Penguji datang sesuai dengan waktu yang ditentukan</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">2.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Peserta ujian datang 10 menit sebelum ujian dimulai</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">3.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Ujian dipimpin oleh Dosen Pembimbing</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">4.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Peserta ujian berpakaian rapi dan sopan</td>
            </tr>
          </tbody>
        </table>
      </td>
      <td style="width: 50%; vertical-align: top; padding-left: 10px; border: none;">
        <table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; border: none;">
          <tbody>
            <tr>
              <td style="width: 18px; vertical-align: top; padding: 1px 0; border: none;">5.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Diutamakan menggunakan jas hitam berdasi dan menggunakan sepatu bagi laki-laki. Bagi Perempuan diutamakan menggunakan pakaian berwarna hitam dan menggunakan jas almamater kampus.</td>
            </tr>
            <tr>
              <td style="vertical-align: top; padding: 1px 0; border: none;">6.</td>
              <td style="vertical-align: top; padding: 1px 0; border: none;">Hal-hal yang belum diatur akan dilengkapi kemudian, dan bila ada kekeliruan akan diperbaiki sebagaimana mestinya</td>
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>

<table class="borderless-table" data-borderless="true" style="width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 0.75rem; border: none;">
  <tbody>
    <tr>
      <td style="width: 55%; border: none;">&nbsp;</td>
      <td style="width: 45%; text-align: center; font-weight: 700; text-transform: uppercase; border: none;">
        TIM PANITIA MUNAQOSYAH
      </td>
    </tr>
  </tbody>
</table>`,
    table_enabled: false,
    rules_note_enabled: false,
    rules_note_title: '',
    rules_note_text: '',
    columns: [],
    show_signature_date: false,
    signature_spacing: 'compact',
    single_signature_align: 'right',
    font_family: 'Times New Roman',
    signatures: [],
    copies_enabled: false,
    copies_list: [],
    placement_targets: ['mahasiswa_tugas_akhir', 'admin_tugas_akhir', 'dosen_penguji'],
    document_role: 'jadwal_sidang_munaqosyah',
  },
};

export const SETTING_KEY_DOC_TEMPLATES = 'doc_templates_config';

export function useDocumentTemplatesConfig() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['doc-templates-config'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('*')
        .eq('setting_key', SETTING_KEY_DOC_TEMPLATES)
        .maybeSingle();

      if (error) {
        console.error('Error fetching doc templates config:', error);
        return defaultDocumentTemplates;
      }

      if (data?.setting_value) {
        try {
          const parsed = JSON.parse(data.setting_value) as AllDocumentTemplatesMap;
          const deletedCodes: string[] = (parsed as any)._deleted_codes || [];

          // Mulai dari default template yang belum dihapus oleh Admin
          const merged: AllDocumentTemplatesMap = {};
          for (const key of Object.keys(defaultDocumentTemplates)) {
            if (!deletedCodes.includes(key)) {
              merged[key] = { ...defaultDocumentTemplates[key] };
            }
          }

          // Gabungkan dengan template yang tersimpan di database
          for (const key of Object.keys(parsed)) {
            if (key === '_deleted_codes') continue;
            if (deletedCodes.includes(key)) continue;

            // Normalisasi kode legacy kartu bimbingan: lipat 'kartu_bimbingan_tugas_akhir' ke canonical 'kartu_bimbingan_ta'
            if (key === 'kartu_bimbingan_tugas_akhir') {
              if (!deletedCodes.includes('kartu_bimbingan_ta')) {
                const legacyTa = parsed[key];
                merged['kartu_bimbingan_ta'] = {
                  ...(merged['kartu_bimbingan_ta'] || defaultDocumentTemplates.kartu_bimbingan_ta),
                  ...legacyTa,
                  code: 'kartu_bimbingan_ta',
                  name: legacyTa.name || 'Kartu Bimbingan Tugas Akhir',
                };
              }
              continue; // Hindari duplikasi key di merged
            }

            // Jika template surat_pengesahan_proposal di database masih memakai template generik awal
            if (
              key === 'surat_pengesahan_proposal' &&
              (parsed[key]?.body_text_template?.includes('Dengan ini menerangkan bahwa mahasiswa') || parsed[key]?.document_title === 'SURAT PENGESAHAN PROPOSAL')
            ) {
              merged[key] = { ...defaultDocumentTemplates.surat_pengesahan_proposal, ...parsed[key], document_title: 'NOTA DINAS', show_kop: false, show_footer: false, show_student_info: false, content_mode: 'text_only', table_enabled: false, show_signature_date: false, body_text_template: defaultDocumentTemplates.surat_pengesahan_proposal.body_text_template };
              continue;
            }

            // Jika template surat_pengesahan_tugas_akhir di database masih memakai template generik awal
            if (
              key === 'surat_pengesahan_tugas_akhir' &&
              (parsed[key]?.body_text_template?.includes('Dengan ini menerangkan bahwa mahasiswa') || parsed[key]?.document_title === 'SURAT PENGESAHAN TUGAS AKHIR')
            ) {
              merged[key] = { ...defaultDocumentTemplates.surat_pengesahan_tugas_akhir, ...parsed[key], document_title: 'NOTA DINAS', show_kop: false, show_footer: false, show_student_info: false, content_mode: 'text_only', table_enabled: false, show_signature_date: false, body_text_template: defaultDocumentTemplates.surat_pengesahan_tugas_akhir.body_text_template };
              continue;
            }

            // Normalisasi lembar_nilai_sempro: pastikan memakai format standar resmi (5 kriteria rubrik berbobot, 4 kolom No/Kriteria Penilaian/Bobot/Nilai, 1 tanda tangan kanan)
            if (
              key === 'lembar_nilai_sempro' &&
              (parsed[key]?.columns?.some((c: any) => c.id === 'examiner_scores' || c.id === 'weighted_score') ||
                (parsed[key]?.signatures?.length ?? 0) > 1 ||
                parsed[key]?.document_title !== 'FORMAT PENILAIAN')
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.lembar_nilai_sempro,
                ...parsed[key],
                document_title: 'FORMAT PENILAIAN',
                document_subtitle: '',
                columns: defaultDocumentTemplates.lembar_nilai_sempro.columns,
                signatures: defaultDocumentTemplates.lembar_nilai_sempro.signatures,
                student_bio_fields: defaultDocumentTemplates.lembar_nilai_sempro.student_bio_fields,
                single_signature_align: 'right',
                table_enabled: true,
              };
              continue;
            }

            // Normalisasi lembar_nilai_sidang: pastikan memakai format standar resmi (13 kriteria rubrik terarah, 3 kolom NO/KOMPONEN/NILAI ANGKA, 1 tanda tangan kanan)
            if (
              key === 'lembar_nilai_sidang' &&
              (parsed[key]?.columns?.some((c: any) => c.id === 'examiner_scores' || c.id === 'weighted_score') ||
                (parsed[key]?.signatures?.length ?? 0) > 1 ||
                parsed[key]?.document_title !== 'FORMAT PENILAIAN')
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.lembar_nilai_sidang,
                ...parsed[key],
                document_title: 'FORMAT PENILAIAN',
                document_subtitle: '',
                columns: defaultDocumentTemplates.lembar_nilai_sidang.columns,
                signatures: defaultDocumentTemplates.lembar_nilai_sidang.signatures,
                student_bio_fields: defaultDocumentTemplates.lembar_nilai_sidang.student_bio_fields,
                single_signature_align: 'right',
                table_enabled: true,
              };
              continue;
            }

            // Normalisasi berita_acara_sempro: migrasi format lama ke format resmi BERITA ACARA SEMINAR PROPOSAL TUGAS AKHIR
            // Tanpa menimpa kustomisasi baru yang sudah disimpan Admin
            if (
              key === 'berita_acara_sempro' &&
              (parsed[key]?.document_title === 'BERITA ACARA SEMINAR PROPOSAL SKRIPSI' ||
                parsed[key]?.body_text_template?.includes('Dewan Penguji telah melakukan evaluasi komprehensif') ||
                parsed[key]?.body_text_template?.includes('(Ketua Sidang)'))
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.berita_acara_sempro,
                ...parsed[key],
                document_title: 'BERITA ACARA SEMINAR PROPOSAL TUGAS AKHIR',
                document_subtitle: 'Program Studi Pendidikan Bahasa Arab\nSekolah Tinggi Ilmu Tarbiyah Madani',
                show_kop: true,
                show_footer: true,
                show_student_info: false,
                content_mode: 'text_only',
                body_text_enabled: true,
                body_text_template: defaultDocumentTemplates.berita_acara_sempro.body_text_template,
                table_enabled: false,
                rules_note_enabled: false,
                rules_note_title: '',
                rules_note_text: '',
                signatures: [],
                copies_enabled: false,
                copies_list: [],
                show_signature_date: false,
              };
              continue;
            }

            // Normalisasi surat_tugas_sempro: migrasi format lama ke format resmi SURAT TUGAS MENGUJI SEMINAR PROPOSAL TUGAS AKHIR
            // Tanpa menimpa kustomisasi baru yang sudah disimpan Admin
            if (
              key === 'surat_tugas_sempro' &&
              (parsed[key]?.document_title === 'SURAT TUGAS PENGUJI SEMINAR PROPOSAL' ||
                parsed[key]?.document_subtitle === 'NOMOR: {{nomor_surat}}' ||
                parsed[key]?.body_text_template?.includes('memberikan tugas pengujian kepada:') ||
                parsed[key]?.body_text_template?.includes('text-transform: uppercase; line-height: 1.5; vertical-align: top;">{{judul_tugas_akhir}}'))
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.surat_tugas_sempro,
                ...parsed[key],
                name: defaultDocumentTemplates.surat_tugas_sempro.name,
                document_title: 'SURAT TUGAS MENGUJI SEMINAR PROPOSAL TUGAS AKHIR',
                document_subtitle: 'Nomor: {{nomor_surat}}',
                show_kop: true,
                show_footer: true,
                show_student_info: false,
                content_mode: 'text_only',
                body_text_enabled: true,
                body_text_template: defaultDocumentTemplates.surat_tugas_sempro.body_text_template,
                table_enabled: false,
                signatures: defaultDocumentTemplates.surat_tugas_sempro.signatures,
                single_signature_align: 'right',
                show_signature_date: true,
              };
              continue;
            }

            // Normalisasi berita_acara_sidang: migrasi format lama ke format resmi BERITA ACARA MUNAQOSYAH TUGAS AKHIR
            if (
              key === 'berita_acara_sidang' &&
              (parsed[key]?.document_title === 'BERITA ACARA SIDANG MUNAQASYAH TUGAS AKHIR' ||
                parsed[key]?.body_text_template?.includes('Dewan Sidang memutuskan:'))
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.berita_acara_sidang,
                ...parsed[key],
                name: defaultDocumentTemplates.berita_acara_sidang.name,
                document_title: defaultDocumentTemplates.berita_acara_sidang.document_title,
                document_subtitle: defaultDocumentTemplates.berita_acara_sidang.document_subtitle,
                show_kop: true,
                show_footer: true,
                show_student_info: false,
                content_mode: 'text_only',
                body_text_enabled: true,
                body_text_template: defaultDocumentTemplates.berita_acara_sidang.body_text_template,
                table_enabled: false,
                rules_note_enabled: false,
                rules_note_title: '',
                rules_note_text: '',
                signatures: [],
                copies_enabled: false,
                copies_list: [],
                show_signature_date: false,
              };
              continue;
            }

            // Normalisasi surat_tugas_sidang: migrasi format lama ke format resmi SURAT TUGAS MENGUJI MUNAQOSYAH TUGAS AKHIR
            if (
              key === 'surat_tugas_sidang' &&
              (parsed[key]?.document_title === 'SURAT TUGAS DEWAN PENGUJI MUNAQASYAH' ||
                parsed[key]?.document_subtitle === 'NOMOR: {{nomor_surat}}' ||
                parsed[key]?.body_text_template?.includes('Ketua Sekolah Tinggi Ilmu Tarbiyah Madani (STITMA) Yogyakarta, menugaskan'))
            ) {
              merged[key] = {
                ...defaultDocumentTemplates.surat_tugas_sidang,
                ...parsed[key],
                name: defaultDocumentTemplates.surat_tugas_sidang.name,
                document_title: defaultDocumentTemplates.surat_tugas_sidang.document_title,
                document_subtitle: defaultDocumentTemplates.surat_tugas_sidang.document_subtitle,
                show_kop: true,
                show_footer: true,
                show_student_info: false,
                content_mode: 'text_only',
                body_text_enabled: true,
                body_text_template: defaultDocumentTemplates.surat_tugas_sidang.body_text_template,
                table_enabled: false,
                signatures: defaultDocumentTemplates.surat_tugas_sidang.signatures,
                single_signature_align: 'right',
                show_signature_date: true,
              };
              continue;
            }

            if (merged[key]) {
              merged[key] = {
                ...merged[key],
                ...parsed[key],
                columns: parsed[key].columns || merged[key].columns,
                signatures: parsed[key].signatures || merged[key].signatures,
                single_signature_align: parsed[key].single_signature_align || merged[key].single_signature_align,
                font_family: parsed[key].font_family || merged[key].font_family,
                custom_margins: parsed[key].custom_margins || merged[key].custom_margins,
              };
            } else {
              merged[key] = parsed[key];
            }
          }



          Object.defineProperty(merged, '_deleted_codes', {
            value: deletedCodes,
            enumerable: false,
            writable: true,
            configurable: true,
          });
          return merged;
        } catch (e) {
          console.error('Failed to parse doc_templates_config JSON:', e);
        }
      }

      return defaultDocumentTemplates;
    },
  });

  const mutation = useMutation({
    mutationFn: async (updatedMap: AllDocumentTemplatesMap) => {
      const deletedCodes = (updatedMap as any)._deleted_codes || [];
      const jsonValue = JSON.stringify({ ...updatedMap, _deleted_codes: deletedCodes });
      const { error } = await supabase
        .from('app_settings')
        .upsert(
          { setting_key: SETTING_KEY_DOC_TEMPLATES, setting_value: jsonValue },
          { onConflict: 'setting_key' }
        );

      if (error) throw error;
      return updatedMap;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['doc-templates-config'], data);
      queryClient.invalidateQueries({ queryKey: ['doc-templates-config'] });
      toast.success('Konfigurasi template dokumen berhasil disimpan');
    },
    onError: (err: any) => {
      toast.error('Gagal menyimpan template dokumen: ' + err.message);
    },
  });

  const getTemplate = (code: string, fallbackModule?: string): SingleDocumentTemplate => {
    const map = query.data || defaultDocumentTemplates;
    const deletedCodes: string[] = (map as any)._deleted_codes || [];
    const canonicalCode = code === 'kartu_bimbingan_tugas_akhir' ? 'kartu_bimbingan_ta' : code;

    // 1. Cocokkan kode langsung jika ada di template aktif
    if (map[canonicalCode]) return map[canonicalCode];
    if (map[code]) return map[code];

    // 2. Jika mencari template Kartu Bimbingan Tugas Akhir
    if (
      code === 'kartu_bimbingan_ta' ||
      code === 'kartu_bimbingan_tugas_akhir' ||
      code.includes('bimbingan_ta') ||
      (fallbackModule === 'tugas_akhir' && !code.includes('proposal') && !code.includes('laporan'))
    ) {
      const taTemplate = Object.values(map).find(
        (t) =>
          t.document_role === 'kartu_bimbingan_ta' ||
          t.table_dataset_id === 'riwayat_bimbingan_ta' ||
          (t.data_source_module === 'tugas_akhir' && (t.code.includes('bimbingan') || t.name?.toLowerCase().includes('bimbingan')) && !t.code.includes('dpa') && !t.code.includes('proposal')) ||
          (t.placement_targets?.includes('mahasiswa_tugas_akhir') && t.table_enabled && !t.code.includes('proposal'))
      );
      if (taTemplate) return taTemplate;
    }

    // 3. Jika mencari template Surat Pengesahan Proposal TA
    if (code === 'surat_pengesahan_proposal' || (code.includes('proposal') && code.includes('pengesahan'))) {
      const proposalTemplate = Object.values(map).find(
        (t) =>
          t.document_role === 'surat_pengesahan_proposal' ||
          t.code === 'surat_pengesahan_proposal' ||
          t.code.includes('proposal') ||
          t.name?.toLowerCase().includes('proposal') ||
          (t.data_source_module === 'tugas_akhir' && !t.table_enabled && !t.code.includes('tugas_akhir'))
      );
      if (proposalTemplate) return proposalTemplate;
    }

    // 3.b Jika mencari template Surat Pengesahan Tugas Akhir
    if (
      code === 'surat_pengesahan_tugas_akhir' ||
      (code.includes('pengesahan') && (code.includes('tugas_akhir') || code.includes('skripsi') || code.includes('munaqasyah')) && !code.includes('proposal'))
    ) {
      const taPengesahanTemplate = Object.values(map).find(
        (t) =>
          t.document_role === 'surat_pengesahan_tugas_akhir' ||
          t.code === 'surat_pengesahan_tugas_akhir' ||
          (t.name?.toLowerCase().includes('pengesahan') && (t.name?.toLowerCase().includes('tugas akhir') || t.name?.toLowerCase().includes('skripsi')) && !t.name?.toLowerCase().includes('proposal'))
      );
      if (taPengesahanTemplate) return taPengesahanTemplate;
    }

    // 4. Jika mencari template KRS
    if (code === 'krs' || fallbackModule === 'akademik') {
      const krsTemplate = Object.values(map).find(
        (t) =>
          t.document_role === 'krs' ||
          t.code === 'krs' ||
          t.table_dataset_id === 'daftar_mata_kuliah_krs' ||
          t.code.includes('krs') ||
          t.name?.toLowerCase().includes('krs') ||
          t.name?.toLowerCase().includes('rencana studi') ||
          t.placement_targets?.includes('mahasiswa_krs')
      );
      if (krsTemplate) return krsTemplate;
    }

    // 5. Jika mencari template DPA
    if (code === 'kartu_bimbingan_dpa' || code.includes('dpa')) {
      const dpaTemplate = Object.values(map).find(
        (t) =>
          t.document_role === 'kartu_bimbingan_dpa' ||
          t.code === 'kartu_bimbingan_dpa' ||
          t.code.includes('dpa') ||
          t.name?.toLowerCase().includes('dpa') ||
          t.name?.toLowerCase().includes('perwalian') ||
          t.placement_targets?.includes('dosen_perwalian_dpa')
      );
      if (dpaTemplate) return dpaTemplate;
    }

    // 6. Fallback ke default sistem bawaan HANYA JIKA belum pernah dihapus oleh admin
    if (!deletedCodes.includes(canonicalCode) && defaultDocumentTemplates[canonicalCode]) {
      return defaultDocumentTemplates[canonicalCode];
    }
    if (!deletedCodes.includes(code) && defaultDocumentTemplates[code]) {
      return defaultDocumentTemplates[code];
    }

    // 7. Fallback ke template aktif pertama yang tersedia di map
    const available = Object.values(map);
    return available[0] || defaultDocumentTemplates.kartu_bimbingan_ta;
  };

  const updateSingleTemplate = (code: string, updated: SingleDocumentTemplate) => {
    const canonicalCode = code === 'kartu_bimbingan_tugas_akhir' ? 'kartu_bimbingan_ta' : code;
    const currentMap = { ...(query.data || defaultDocumentTemplates) };
    const deletedCodes: string[] = [...((currentMap as any)._deleted_codes || [])].filter(
      (c) => c !== canonicalCode && c !== code
    );
    if (canonicalCode === 'kartu_bimbingan_ta') {
      delete currentMap['kartu_bimbingan_tugas_akhir'];
    }
    const newMap: AllDocumentTemplatesMap = {
      ...currentMap,
      [canonicalCode]: { ...updated, code: canonicalCode },
    };
    Object.defineProperty(newMap, '_deleted_codes', {
      value: deletedCodes,
      enumerable: false,
      writable: true,
      configurable: true,
    });
    mutation.mutate(newMap);
  };

  const createNewTemplate = (code: string, newTemplate: SingleDocumentTemplate) => {
    const canonicalCode = code === 'kartu_bimbingan_tugas_akhir' ? 'kartu_bimbingan_ta' : code;
    const currentMap = { ...(query.data || defaultDocumentTemplates) };
    const deletedCodes: string[] = [...((currentMap as any)._deleted_codes || [])].filter(
      (c) => c !== canonicalCode && c !== code
    );
    const newMap: AllDocumentTemplatesMap = {
      ...currentMap,
      [canonicalCode]: { ...newTemplate, code: canonicalCode },
    };
    Object.defineProperty(newMap, '_deleted_codes', {
      value: deletedCodes,
      enumerable: false,
      writable: true,
      configurable: true,
    });
    mutation.mutate(newMap);
  };

  const deleteTemplate = (code: string) => {
    const currentMap = { ...(query.data || defaultDocumentTemplates) };
    const deletedCodes: string[] = [...((currentMap as any)._deleted_codes || [])];
    const codesToDelete =
      code === 'kartu_bimbingan_ta' || code === 'kartu_bimbingan_tugas_akhir'
        ? ['kartu_bimbingan_ta', 'kartu_bimbingan_tugas_akhir']
        : [code];

    for (const c of codesToDelete) {
      if (!deletedCodes.includes(c)) {
        deletedCodes.push(c);
      }
      delete currentMap[c];
    }
    Object.defineProperty(currentMap, '_deleted_codes', {
      value: deletedCodes,
      enumerable: false,
      writable: true,
      configurable: true,
    });
    mutation.mutate(currentMap);
  };

  return {
    templatesMap: query.data || defaultDocumentTemplates,
    isLoading: query.isLoading,
    getTemplate,
    updateSingleTemplate,
    createNewTemplate,
    deleteTemplate,
    saveAllTemplates: mutation.mutate,
    isUpdating: mutation.isPending,
  };
}
