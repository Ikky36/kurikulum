import React, { useRef } from 'react';
import {
  useDocumentSettings,
  DocumentLayoutSettings,
  getEffectiveDocumentMargins,
  getEffectiveHeaderBannerConfig,
  getEffectiveFooterBannerConfig,
} from '@/lib/documentSettings';
import {
  useDocumentTemplatesConfig,
  SingleDocumentTemplate,
  defaultStudentBioFields,
  getSignatureSpacingClass,
  QR_VERIFY_FIELD_DEFINITIONS,
  isDocumentQrEnabled,
  resolveEffectiveQrVerifyFields,
} from '@/lib/documentTemplateTypes';
import { interpolateVariables, getDummyValueForColumn } from '@/lib/documentDataSources';
import { printElementById } from '@/lib/printUtils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Printer, X, Download, ShieldCheck, Info, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import DOMPurify from 'dompurify';
import { determineGradeFromScore } from '@/lib/taAssessmentTypes';

export interface DocumentSignatureData {
  name: string;
  id_number?: string; // NIP, NIDN, or NIM
  signature_url?: string | null;
  paraf_url?: string | null;
  signed_at?: string | Date | null; // Timestamp tanggal pengesahan/tanda tangan
  is_approved?: boolean; // Menandakan bahwa penandatangan telah menyetujui/mengesahkan secara resmi
}

export interface DocumentVerificationData {
  id?: string;
  docType?: string;
  docTitle?: string;
  studentName?: string;
  studentNim?: string;
  studentProgram?: string;
  topicTitle?: string;
  isFullyApproved?: boolean;
  adv1Name?: string;
  adv1Nidn?: string;
  adv1Date?: string;
  adv1Approved?: boolean;
  kaprodiName?: string;
  kaprodiNidn?: string;
  kaprodiDate?: string;
  kaprodiApproved?: boolean;
  activityCount?: number;
  // Seminar & Sidang specific fields
  examDate?: string;
  room?: string;
  chairpersonName?: string;
  chairpersonNip?: string;
  chairpersonApproved?: boolean;
  finalScore?: number | string | null;
  finalGrade?: string | null;
  resultStatus?: string | null;
  revisionDeadline?: string | null;
  examinersList?: string | null;
  docNumber?: string | null;
}

export function encodeVerificationBitmask(fields: ReturnType<typeof resolveEffectiveQrVerifyFields>): number {
  let mask = 0;
  QR_VERIFY_FIELD_DEFINITIONS.forEach((def, idx) => {
    if (fields[def.key]) {
      mask |= (1 << idx);
    }
  });
  return mask;
}

export function decodeVerificationBitmask(mask: number): ReturnType<typeof resolveEffectiveQrVerifyFields> {
  const result: Record<string, boolean> = {};
  QR_VERIFY_FIELD_DEFINITIONS.forEach((def, idx) => {
    result[def.key] = (mask & (1 << idx)) !== 0;
  });
  return result as ReturnType<typeof resolveEffectiveQrVerifyFields>;
}

export function resolveEffectiveQrPlacement(
  template?: Partial<SingleDocumentTemplate> | null,
  docSettings?: Partial<DocumentLayoutSettings> | null
): { enabled: boolean; position: 'signature_side' | 'footer_left' | 'bottom_right' } {
  const enabled = docSettings?.qr_code_enabled !== false && isDocumentQrEnabled(template);
  const pos =
    !template?.qr_position || template.qr_position === 'inherit'
      ? (docSettings?.qr_code_position === 'footer' ? 'footer_left' : 'signature_side')
      : template.qr_position;
  return { enabled, position: pos };
}

export function buildDocumentVerificationUrl(params: {
  template: SingleDocumentTemplate;
  templateCode: string;
  docSettings: Partial<DocumentLayoutSettings>;
  documentId?: string;
  documentTitle?: string;
  verificationData?: DocumentVerificationData;
  studentInfo?: Record<string, any>;
  signaturesData?: Record<string, DocumentSignatureData>;
  variables?: Record<string, any>;
  resolvedVariables?: Record<string, any>;
}): string {
  if (typeof window === 'undefined') return '';
  const {
    template,
    templateCode,
    docSettings,
    documentId,
    documentTitle,
    verificationData,
    studentInfo,
    signaturesData,
    variables,
    resolvedVariables,
  } = params;

  const origin = window.location.origin;
  const docSlug = templateCode || template.code || 'kartu_bimbingan_ta';
  const shortId = documentId ? documentId.slice(0, 8) : 'sample';

  // 1. Opsi Ultra-Clean: Hanya URL ber-ID murni
  if (docSettings.qr_code_density === 'ultra_clean') {
    return `${origin}/v?doc=${encodeURIComponent(docSlug)}&id=${documentId || 'sample'}`;
  }

  const effectiveFields = resolveEffectiveQrVerifyFields(template, docSettings);
  const varsContext = resolvedVariables || variables || {};
  const customDocTitle = template.qr_custom_doc_title?.trim()
    ? interpolateVariables(template.qr_custom_doc_title.trim(), varsContext)
    : '';
  const finalDocTitle = customDocTitle || verificationData?.docTitle || documentTitle || template.document_title || '';
  const customNote = template.qr_custom_note?.trim()
    ? interpolateVariables(template.qr_custom_note.trim(), varsContext).slice(0, 120)
    : '';
  const customFieldsTuples = (template.qr_custom_fields || [])
    .filter((f) => f.label?.trim() && f.value_template?.trim())
    .slice(0, 6)
    .map((f) => [
      f.label.trim().slice(0, 32),
      interpolateVariables(f.value_template.trim(), varsContext).slice(0, 60),
    ]);

  // 2. Opsi Tradisional Padat (Legacy Object format)
  if (docSettings.qr_code_density === 'detailed') {
    const legacyBase = `${origin}/verifikasi-dokumen?doc=${encodeURIComponent(docSlug)}&id=${documentId || 'sample'}`;
    const legacyPayload: Record<string, any> = {
      id: shortId,
      fullId: documentId || '',
      doc: docSlug,
      dt: finalDocTitle,
      nm: verificationData?.studentName || studentInfo?.name || '',
      nim: verificationData?.studentNim || studentInfo?.nim || '',
      pr: verificationData?.studentProgram || studentInfo?.program || '',
      tl: verificationData?.topicTitle || variables?.['topic_title'] || variables?.['submission_title'] || variables?.['judul_tugas_akhir'] || '',
      st: (verificationData?.isFullyApproved ?? (signaturesData?.chairperson?.is_approved || signaturesData?.kaprodi?.is_approved || false)) ? 'approved' : 'pending',
      a1: verificationData?.adv1Name || signaturesData?.advisor_1?.name || '',
      ad1: verificationData?.adv1Nidn || signaturesData?.advisor_1?.id_number || '',
      da1: verificationData?.adv1Date || (signaturesData?.advisor_1?.signed_at ? String(signaturesData.advisor_1.signed_at) : ''),
      ok1: (verificationData?.adv1Approved ?? signaturesData?.advisor_1?.is_approved) ? 1 : 0,
      kp: verificationData?.kaprodiName || signaturesData?.kaprodi?.name || docSettings.kaprodi_name || '',
      kpd: verificationData?.kaprodiNidn || signaturesData?.kaprodi?.id_number || docSettings.kaprodi_nidn || '',
      dkp: verificationData?.kaprodiDate || (signaturesData?.kaprodi?.signed_at ? String(signaturesData.kaprodi.signed_at) : ''),
      okk: (verificationData?.kaprodiApproved ?? signaturesData?.kaprodi?.is_approved) ? 1 : 0,
      cnt: verificationData?.activityCount ?? 0,
      ed: verificationData?.examDate || '',
      rm: verificationData?.room || '',
      ch: verificationData?.chairpersonName || signaturesData?.chairperson?.name || '',
      sc: verificationData?.finalScore ?? '',
      gr: verificationData?.finalGrade || '',
      rs: verificationData?.resultStatus || '',
      rd: verificationData?.revisionDeadline || '',
      exs: verificationData?.examinersList || '',
      no: verificationData?.docNumber || variables?.nomor_surat || '',
    };
    if (template.qr_verify_mode === 'custom') {
      legacyPayload.vf = encodeVerificationBitmask(effectiveFields);
    }
    if (customNote) legacyPayload.nt = customNote;
    if (customFieldsTuples.length > 0) legacyPayload.cf = customFieldsTuples;
    const token = encodeVerificationPayload(legacyPayload);
    return token ? `${legacyBase}&v=${token}` : legacyBase;
  }

  // 3. Default (Rekomendasi Utama): Payload Ringkas Dinamis yang Membawa Info Dokumen Spesifik
  const isApproved = (
    verificationData?.isFullyApproved ??
    (signaturesData?.chairperson?.is_approved || signaturesData?.kaprodi?.is_approved || false)
  ) ? 1 : 0;

  const payload: Record<string, any> = {
    id: shortId,
    fullId: documentId || '',
    doc: docSlug,
    st: isApproved ? 'approved' : 'pending',
  };

  if (finalDocTitle) {
    payload.dt = finalDocTitle;
  }
  if (template.qr_verify_mode === 'custom') {
    payload.vf = encodeVerificationBitmask(effectiveFields);
  }
  if (customNote) {
    payload.nt = customNote;
  }
  if (customFieldsTuples.length > 0) {
    payload.cf = customFieldsTuples;
  }

  if (effectiveFields.show_student_name) {
    const nm = (verificationData?.studentName || studentInfo?.name || '').slice(0, 32);
    if (nm) payload.nm = nm;
  }
  if (effectiveFields.show_student_nim) {
    const nim = verificationData?.studentNim || studentInfo?.nim || '';
    if (nim) payload.nim = nim;
  }
  if (effectiveFields.show_student_prodi) {
    const pr = verificationData?.studentProgram || studentInfo?.program || '';
    if (pr) payload.pr = pr;
  }
  if (effectiveFields.show_topic_title) {
    const tl = (verificationData?.topicTitle || variables?.['topic_title'] || variables?.['submission_title'] || variables?.['judul_tugas_akhir'] || '').slice(0, 48);
    if (tl) payload.tl = tl;
  }

  // Pejabat & Penandatangan
  if (effectiveFields.show_signers) {
    const a1 = (verificationData?.adv1Name || signaturesData?.advisor_1?.name || '').slice(0, 26);
    if (a1) payload.a1 = a1;

    const kp = (verificationData?.kaprodiName || signaturesData?.kaprodi?.name || docSettings.kaprodi_name || '').slice(0, 26);
    if (kp) payload.kp = kp;

    const ch = (verificationData?.chairpersonName || signaturesData?.chairperson?.name || '').slice(0, 26);
    if (ch) payload.ch = ch;
  }

  // Data spesifik seminar / sidang / surat tugas / lembar nilai
  if (verificationData?.finalScore !== undefined && verificationData?.finalScore !== null && verificationData?.finalScore !== '') {
    payload.sc = verificationData.finalScore;
  }
  if (verificationData?.finalGrade) {
    payload.gr = verificationData.finalGrade;
  }
  if (verificationData?.resultStatus) {
    payload.rs = verificationData.resultStatus;
  }
  if (verificationData?.examDate) {
    payload.ed = verificationData.examDate;
  }
  if (verificationData?.room) {
    payload.rm = verificationData.room;
  }
  if (verificationData?.revisionDeadline) {
    payload.rd = verificationData.revisionDeadline;
  }
  if (verificationData?.examinersList) {
    payload.exs = verificationData.examinersList.slice(0, 60);
  }
  if (effectiveFields.show_doc_number && (verificationData?.docNumber || variables?.nomor_surat)) {
    payload.no = verificationData?.docNumber || variables?.nomor_surat;
  }

  if (effectiveFields.show_activity_summary && verificationData?.activityCount !== undefined) {
    payload.cnt = verificationData.activityCount;
  }

  const token = encodeVerificationPayload(payload);
  const base = `${origin}/v?doc=${encodeURIComponent(docSlug)}&id=${documentId || shortId}`;
  return token ? `${base}&v=${token}` : base;
}

export function encodeVerificationPayload(obj: any): string {
  try {
    const jsonStr = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (e) {
    return '';
  }
}

export function decodeVerificationPayload(str: string): any {
  try {
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));

    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }

    // Handle legacy model array ringkas: [id, nm, nim, pr, st, a1, kp, cnt, tl, doc]
    if (Array.isArray(parsed)) {
      const [id, nm, nim, pr, isApproved, a1, kp, cnt, tl, doc] = parsed;
      const approved = isApproved === 1 || isApproved === '1' || isApproved === 'approved';
      return {
        id: id || 'DOC',
        fullId: id || '',
        doc: doc || 'kartu_bimbingan_ta',
        nm: nm || '',
        nim: nim || '',
        pr: pr || '',
        tl: tl || '',
        st: approved ? 'approved' : 'pending',
        a1: a1 || '',
        ad1: '',
        ok1: approved ? 1 : 0,
        kp: kp || '',
        kpd: '',
        okk: approved ? 1 : 0,
        cnt: cnt || 0,
      };
    }

    return parsed;
  } catch (e) {
    return null;
  }
}

export interface UniversalDocumentContainerProps {
  templateCode: string;
  templateOverride?: SingleDocumentTemplate;
  docSettingsOverride?: Partial<DocumentLayoutSettings>;
  containerId?: string;
  documentId?: string; // ID unik dokumen untuk tautan verifikasi keabsahan (QR Code)
  verificationData?: DocumentVerificationData;
  documentTitle?: string;
  documentSubtitle?: string;
  documentDate?: string | Date | null; // Tanggal penetapan dokumen eksplisit
  isPreview?: boolean; // Mode pratinjau editor/customizer (jika true, tampilkan contoh ttd jika ada)
  studentInfo?: {
    name?: string;
    nim?: string;
    program?: string;
    sistem_kuliah?: string;
    semester?: string;
    academic_year?: string;
    [key: string]: any;
  };
  variables?: Record<string, any>;
  metadataItems?: { label: string; value: string | React.ReactNode }[];
  signaturesData?: Record<string, DocumentSignatureData>;
  children?: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

export function UniversalDocumentContainer({
  templateCode,
  templateOverride,
  docSettingsOverride,
  containerId = 'printable-document',
  documentId,
  verificationData,
  documentTitle,
  documentSubtitle,
  documentDate,
  isPreview = false,
  studentInfo,
  variables,
  metadataItems = [],
  signaturesData = {},
  children,
  onClose,
  className = '',
}: UniversalDocumentContainerProps) {
  const { settings: storedDocSettings } = useDocumentSettings();
  const docSettings: DocumentLayoutSettings = docSettingsOverride
    ? { ...storedDocSettings, ...docSettingsOverride }
    : storedDocSettings;
  const { getTemplate } = useDocumentTemplatesConfig();
  const template: SingleDocumentTemplate =
    templateOverride ||
    getTemplate(templateCode) ||
    defaultDocumentTemplates[templateCode] ||
    defaultDocumentTemplates.kartu_bimbingan_ta;

  const rawTitle = documentTitle || template.document_title;
  const rawSubtitle = documentSubtitle || template.document_subtitle;

  // Resolusi margin efektif dokumen (mengakomodasi tanpa kop surat vs dengan kop surat vs kustom template)
  const {
    isUsingKop,
    marginTop: effectiveMarginTop,
    marginBottom: effectiveMarginBottom,
    marginLeft: effectiveMarginLeft,
    marginRight: effectiveMarginRight,
  } = getEffectiveDocumentMargins(template, docSettings);

  const isA4 = docSettings.paper_size === 'A4';
  // Orientasi ditentukan oleh konfigurasi template dokumen yang diatur Admin (fallback ke global docSettings)
  const effectiveOrientation = template.orientation || docSettings.orientation || 'portrait';
  const isPortrait = effectiveOrientation === 'portrait';
  const headerBanner = getEffectiveHeaderBannerConfig(docSettings, effectiveOrientation);
  const footerBanner = getEffectiveFooterBannerConfig(docSettings, effectiveOrientation);

  // Identifikasi format penilaian sidang tugas akhir resmi
  const isFormatPenilaianSidang =
    templateCode === 'lembar_nilai_sidang' ||
    template?.code === 'lembar_nilai_sidang' ||
    template?.document_role === 'lembar_nilai_sidang';

  // Identifikasi format penilaian seminar proposal resmi
  const isFormatPenilaianSempro =
    templateCode === 'lembar_nilai_sempro' ||
    template?.code === 'lembar_nilai_sempro' ||
    template?.document_role === 'lembar_nilai_sempro';

  const isFormatPenilaian = isFormatPenilaianSidang || isFormatPenilaianSempro;

  // Identifikasi format berita acara seminar proposal resmi
  const isFormatBeritaAcaraSempro =
    templateCode === 'berita_acara_sempro' ||
    template?.code === 'berita_acara_sempro' ||
    template?.document_role === 'berita_acara_sempro';

  const examinerSignatureUrl =
    signaturesData?.examiner?.signature_url ||
    signaturesData?.examiner_1?.signature_url ||
    signaturesData?.penguji?.signature_url ||
    null;

  const examinerName =
    signaturesData?.examiner?.name ||
    signaturesData?.examiner_1?.name ||
    signaturesData?.penguji?.name ||
    null;

  // Resolve effective date mechanism: 'last_signature' vs 'today'
  const effectiveDateSource = template.date_source || docSettings.date_source || 'last_signature';

  // Resolusi tata letak tanda tangan tunggal (kiri, tengah, kanan)
  const enabledSignatures = (template.signatures || []).filter((s) => s.enabled);
  const singleAlign = template.single_signature_align || 'center';
  const singleSignatureClass =
    singleAlign === 'right'
      ? 'justify-end pr-2 sm:pr-8'
      : singleAlign === 'left'
      ? 'justify-start pl-2 sm:pl-8'
      : 'justify-center';
  const signatureLayoutClass = enabledSignatures.length === 1 ? singleSignatureClass : 'justify-around';

  const resolvedDate = React.useMemo(() => {
    // 1. Jika mode paksa tanggal hari ini (real-time cetak)
    if (effectiveDateSource === 'today') {
      return new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }

    // 2. Jika mode 'last_signature':
    // Prioritas A: Explicit documentDate prop
    if (documentDate) {
      try {
        const d = new Date(documentDate);
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          });
        }
      } catch (e) {
        console.error('Invalid documentDate:', e);
      }
    }

    // Prioritas B: Cari timestamp tanda tangan/persetujuan paling akhir dari signaturesData YANG SUDAH DISETUJUI
    const signedTimestamps = Object.values(signaturesData)
      .filter((s) => s?.is_approved !== false && Boolean(s?.signed_at))
      .map((s) => s?.signed_at)
      .map((d) => new Date(d!).getTime())
      .filter((t) => !isNaN(t));

    if (signedTimestamps.length > 0) {
      const latestTs = Math.max(...signedTimestamps);
      return new Date(latestTs).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }

    // Prioritas C: Fallback jika belum ada tanda tangan resmi yang disetujui (mengambil tanggal hari ini)
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [effectiveDateSource, documentDate, signaturesData]);

  // Print Handler via isolated iframe printer
  const handlePrint = async () => {
    await printElementById(containerId, {
      paperSize: docSettings.paper_size,
      orientation: effectiveOrientation,
      marginTop: effectiveMarginTop,
      marginBottom: effectiveMarginBottom,
      marginLeft: effectiveMarginLeft,
      marginRight: effectiveMarginRight,
      title: finalTitle,
    });
  };

  // CSS Page sizing for @media print
  const pageSizeStyle = `@page { 
    size: ${docSettings.paper_size} ${effectiveOrientation}; 
    margin: ${effectiveMarginTop}mm ${effectiveMarginRight}mm ${effectiveMarginBottom}mm ${effectiveMarginLeft}mm; 
  }`;

  // Kamus lengkap variabel database yang siap diisi
  const resolvedVariables: Record<string, any> = {
    nama_mahasiswa: studentInfo?.name || variables?.nama_mahasiswa || 'Rizki Sanjaya',
    nim: studentInfo?.nim || variables?.nim || '231.372.118',
    program_studi: studentInfo?.program || variables?.program_studi || docSettings.program_name || 'Pendidikan Bahasa Arab',
    fakultas: docSettings.faculty_name || 'Fakultas Tarbiyah',
    sistem_kuliah: studentInfo?.sistem_kuliah || 'Reguler',
    semester: studentInfo?.semester || '',
    semester_aktif: studentInfo?.semester || '',
    tahun_akademik: variables?.tahun_akademik || studentInfo?.academic_year || '2026/2027',
    tahun_angkatan: studentInfo?.academic_year?.split('/')[0] || studentInfo?.angkatan || '2023',
    nama_kampus: docSettings.institution_line_2 || 'Sekolah Tinggi Ilmu Tarbiyah Madani',
    kota_institusi: docSettings.default_city || 'Bantul',
    nama_kaprodi: docSettings.kaprodi_name || 'Zulkifli Hayad, M.Pd.',
    nidn_kaprodi: docSettings.kaprodi_nidn || '2127099202',
    nama_dekan: docSettings.dekan_name || '',
    nidn_dekan: docSettings.dekan_nidn || '',
    tanggal_cetak: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    nomor_surat: variables?.nomor_surat || `147/q.a/B/STITMA/XI/${new Date().getFullYear()}`,
    tanggal_ujian: variables?.tanggal_ujian || '12 November 2026',
    jam_ujian: variables?.jam_ujian || '10.10 - Selesai',
    ruangan_ujian: variables?.ruangan_ujian || 'R. Sidang Lt.2 Masjid',
    judul_tugas_akhir:
      variables?.judul_tugas_akhir ||
      studentInfo?.judul_tugas_akhir ||
      'Implementasi Metode Istiqra’iyah Dalam Pembelajaran Nahwu Dengan Menggunakan Kitab Durus Al-Lughah Karya Dr. Abdurrahim Jilid 1 Pada Santri Kelas X Pondok Pesantren Mardhotullah Al-Islamy Gunungkidul Semester 2 Tahun Ajaran 2025/2026',
    nama_ketua_sidang: variables?.nama_ketua_sidang || 'Dr. Syaiful Anam, M.Pd.',
    daftar_nama_penguji: variables?.daftar_nama_penguji || 'Ibnu Fitrianto, M.Pd., M. Husni Arsyad, S.Hum., M.Pd.',
    nama_penguji_1: variables?.nama_penguji_1 || examinerName || variables?.daftar_nama_penguji || 'Ibnu Fitrianto, M.Pd.',
    nama_penguji_2: variables?.nama_penguji_2 || signaturesData?.examiner_2?.name || 'M. Husni Arsyad, S.Hum., M.Pd.',
    nama_pembimbing_1: variables?.nama_pembimbing_1 || signaturesData?.advisor_1?.name || 'Zulkifli Hayad, M.Pd.',
    nilai_sempro:
      variables?.nilai_sempro !== undefined
        ? variables.nilai_sempro
        : variables?.skor_akhir && variables.skor_akhir !== '-'
        ? `${variables.skor_akhir} ( ${variables?.predikat_huruf || determineGradeFromScore(Number(variables.skor_akhir) || 0).grade} )`
        : '',
    nilai_sidang:
      variables?.nilai_sidang !== undefined
        ? variables.nilai_sidang
        : variables?.skor_akhir && variables.skor_akhir !== '-'
        ? `${variables.skor_akhir} ( ${variables?.predikat_huruf || determineGradeFromScore(Number(variables.skor_akhir) || 0).grade} )`
        : '',
    status_revisi: variables?.status_revisi || '-',
    daftar_kepada_yth:
      variables?.daftar_kepada_yth ||
      'Dr. Syaiful Anam, M.Pd.<br />Ibnu Fitrianto, M.Pd.<br />M. Husni Arsyad, S.Hum., M.Pd.',
    tabel_jadwal_sempro:
      variables?.tabel_jadwal_sempro ||
      `
      <tr>
        <td style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; vertical-align: middle;">1</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Rabu, 02 Desember 2026</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">08.00 - Selesai</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Ruang Sidang Lt.2 Masjid</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">231372102</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Alfil Hosen</td>
        <td style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center; vertical-align: middle; line-height: 1.4;">Analisis penerapan metode sam'iyah syafawiyah dalam mengembangkan kelancaran maharah kalam dan ketepatan pelafalan bahasa arab siswa kelas I MI ICBB tahun ajaran 2026/2027</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Dr. Syaiful Anam, M.Pd., M.Pd.I.</td>
      </tr>
    `,
    tabel_jadwal_sidang:
      variables?.tabel_jadwal_sidang ||
      `
      <tr>
        <td style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; vertical-align: middle;">1</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Kamis, 12 Nov 2026</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">10.10 - Selesai</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">R. Sidang Lt.2 Masjid</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">221372316</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Hamzah Abdul Azziz Alyas</td>
        <td style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center; vertical-align: middle; line-height: 1.4;">Implementasi Metode Istiqra’iyah Dalam Pembelajaran Nahwu Dengan Menggunakan Kitab Durus Al-Lughah Karya Dr. Abdurrahim Jilid 1 Pada Santri Kelas X Pondok Pesantren Mardhotullah Al-Islamy Gunungkidul Semester 2 Tahun Ajaran 2025/2026</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">Ibnu Fitrianto, M.Pd.</td>
        <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">M. Husni Arsyad, S.Hum., M.Pd.</td>
      </tr>
    `,
    tabel_penugasan_penguji:
      variables?.tabel_penugasan_penguji ||
      (template.code === 'surat_tugas_sempro' || template.document_role === 'surat_tugas_sempro'
        ? `
      <tr>
        <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">1</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">M. Husni Arsyad, S.Hum., M.Pd.</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Ketua Sidang</td>
      </tr>
      <tr>
        <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">2</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Dr. Syaiful Anam, M.Pd., M.Pd.I.</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Penguji</td>
      </tr>
    `
        : `
      <tr>
        <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">1</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Dr. Syaiful Anam, M.Pd.</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Ketua Sidang</td>
      </tr>
      <tr>
        <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">2</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Ibnu Fitrianto, M.Pd.</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Penguji 1</td>
      </tr>
      <tr>
        <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">3</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">M. Husni Arsyad, S.Hum., M.Pd.</td>
        <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Penguji 2</td>
      </tr>
    `),
    ttd_ketua_sidang:
      variables?.ttd_ketua_sidang ||
      '<div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>',
    ttd_penguji_1:
      variables?.ttd_penguji_1 ||
      '<div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>',
    ttd_penguji_2:
      variables?.ttd_penguji_2 ||
      '<div style="height: 24px; border-bottom: 1px solid #1e293b; width: 88%; margin: 0 auto;"></div>',
    ttd_penguji_1_bawah: variables?.ttd_penguji_1_bawah || '<div style="height: 55px;"></div>',
    ttd_penguji_2_bawah: variables?.ttd_penguji_2_bawah || '<div style="height: 55px;"></div>',
    ...Object.fromEntries(
      metadataItems
        .filter((m) => typeof m.value === 'string' || typeof m.value === 'number')
        .map((m) => [m.label.toLowerCase().replace(/\s+/g, '_'), String(m.value)])
    ),
    ...(variables || {}),
  };

  const finalTitle = interpolateVariables(rawTitle || '', resolvedVariables);
  const finalSubtitle = interpolateVariables(rawSubtitle || '', resolvedVariables);

  // Konfigurasi QR / Barcode efektif untuk dokumen ini (kombinasi global + per-dokumen)
  const effectiveQr = resolveEffectiveQrPlacement(template, docSettings);

  // Tautan URL resmi untuk pemindaian QR Code Verifikasi Keabsahan
  const verificationUrl = buildDocumentVerificationUrl({
    template,
    templateCode,
    docSettings,
    documentId,
    documentTitle,
    verificationData,
    studentInfo,
    signaturesData,
    variables,
    resolvedVariables,
  });

  return (
    <div className={`relative min-h-screen bg-slate-100 dark:bg-slate-900/90 text-slate-900 py-6 px-2 sm:px-4 ${className}`}>
      <style>{pageSizeStyle}</style>

      {/* TOOLBAR AKSI (Sembunyi saat dicetak) */}
      <div className="no-print max-w-4xl mx-auto mb-6 bg-card border shadow-sm rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs font-semibold">
            Format: {docSettings.paper_size} ({effectiveOrientation === 'portrait' ? 'Portrait' : 'Landscape'})
          </Badge>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Margin: T:{effectiveMarginTop} B:{effectiveMarginBottom} L:{effectiveMarginLeft} R:{effectiveMarginRight} mm {!isUsingKop ? '(Tanpa Kop)' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="default" size="sm" onClick={handlePrint} className="gap-1.5 shadow-sm">
            <Printer className="h-4 w-4" />
            Cetak Dokumen / Simpan PDF
          </Button>
          {onClose && (
            <Button variant="outline" size="sm" onClick={onClose} className="gap-1">
              <X className="h-4 w-4" />
              Tutup
            </Button>
          )}
        </div>
      </div>

      {/* LEMBAR DOKUMEN FISIK (A4 / F4) */}
      <div
        id={containerId}
        className={`bg-white text-slate-900 shadow-xl border mx-auto rounded-sm flex flex-col justify-between transition-all print:shadow-none print:border-none print:m-0 print:w-full print:max-w-none ${
          isPortrait
            ? (isA4 ? 'w-[210mm] max-w-[210mm]' : 'w-[215mm] max-w-[215mm]')
            : (isA4 ? 'w-[297mm] max-w-[297mm]' : 'w-[330mm] max-w-[330mm]')
        }`}
        style={{
          minHeight: isPortrait ? (isA4 ? '297mm' : '330mm') : (isA4 ? '210mm' : '215mm'),
          paddingTop: `${effectiveMarginTop}mm`,
          paddingBottom: `${effectiveMarginBottom}mm`,
          paddingLeft: `${effectiveMarginLeft}mm`,
          paddingRight: `${effectiveMarginRight}mm`,
          fontFamily: template.font_family && template.font_family !== 'inherit'
            ? `"${template.font_family}", Times New Roman, Times, serif`
            : undefined,
        }}
      >
        <div className="w-full flex flex-col">
          {/* 1. KOP SURAT RESMI */}
          {template.show_kop && docSettings.header_mode !== 'none' && (
            <div className={`w-full ${headerBanner.fullBleed ? 'mb-2' : 'mb-4'}`}>
              {/* Mode Gambar Banner Penuh */}
              {docSettings.header_mode === 'image' && headerBanner.imageUrl && (
                <div
                  className={`overflow-hidden ${
                    headerBanner.fullBleed ? 'header-full-bleed mb-3' : 'w-full mb-3'
                  }`}
                  style={
                    headerBanner.fullBleed
                      ? {
                          marginTop: `-${effectiveMarginTop}mm`,
                          marginLeft: `-${effectiveMarginLeft}mm`,
                          marginRight: `-${effectiveMarginRight}mm`,
                          width: `calc(100% + ${effectiveMarginLeft + effectiveMarginRight}mm)`,
                          maxWidth: `calc(100% + ${effectiveMarginLeft + effectiveMarginRight}mm)`,
                        }
                      : undefined
                  }
                >
                  <img
                    src={headerBanner.imageUrl}
                    alt="Kop Surat"
                    className={`w-full block ${
                      headerBanner.heightMode === 'auto'
                        ? 'h-auto'
                        : 'object-cover object-top'
                    }`}
                    style={
                      headerBanner.heightMode === 'auto'
                        ? { width: '100%' }
                        : { width: '100%', height: `${headerBanner.heightMm}mm` }
                    }
                  />
                </div>
              )}

              {/* Mode Gabungan Logo & Teks Dinamis */}
              {docSettings.header_mode === 'text' && (
                <div className="w-full border-b-[2.5px] border-b-slate-900 pb-2 mb-3">
                  <div className="flex items-center justify-between gap-4">
                    {/* Logo Kiri */}
                    {docSettings.header_logo_left_url ? (
                      <img
                        src={docSettings.header_logo_left_url}
                        alt="Logo Institusi"
                        className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 shrink-0" />
                    )}

                    {/* Teks Identitas Kampus */}
                    <div className="text-center flex-1 leading-tight px-2">
                      {docSettings.institution_line_1 && (
                        <p className="text-xs sm:text-sm font-semibold tracking-wider text-slate-700 uppercase">
                          {docSettings.institution_line_1}
                        </p>
                      )}
                      {docSettings.institution_line_2 && (
                        <p className="text-sm sm:text-base font-bold text-slate-900 uppercase">
                          {docSettings.institution_line_2}
                        </p>
                      )}
                      {(docSettings.faculty_name || docSettings.program_name) && (
                        <p className="text-xs sm:text-sm font-bold text-slate-800 uppercase">
                          {[docSettings.faculty_name, docSettings.program_name].filter(Boolean).join(' - ')}
                        </p>
                      )}
                      {docSettings.address_line && (
                        <p className="text-[10px] sm:text-xs text-slate-600 mt-0.5">
                          {docSettings.address_line}
                        </p>
                      )}
                      {docSettings.contact_line && (
                        <p className="text-[9px] sm:text-[11px] text-slate-500">
                          {docSettings.contact_line}
                        </p>
                      )}
                    </div>

                    {/* Logo Kanan (Opsional) */}
                    {docSettings.header_logo_right_url ? (
                      <img
                        src={docSettings.header_logo_right_url}
                        alt="Logo Tambahan"
                        className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 shrink-0" />
                    )}
                  </div>
                  {/* Garis ganda tebal-tipis khas surat dinas */}
                  <div className="border-t border-slate-900 mt-1" />
                </div>
              )}
            </div>
          )}

          {/* 2. JUDUL DOKUMEN */}
          <div className="text-center my-3 font-serif">
            <h1 className="text-base sm:text-lg font-bold tracking-wide uppercase text-slate-900 font-serif">
              {isFormatPenilaian ? 'FORMAT PENILAIAN' : finalTitle}
            </h1>
            {!isFormatPenilaian && finalSubtitle && (
              <h2 className="text-xs sm:text-sm font-semibold tracking-normal text-slate-800 mt-0.5 whitespace-pre-line leading-snug">
                {finalSubtitle}
              </h2>
            )}
          </div>

          {/* 3. BIODATA MAHASISWA & METADATA (DINAMIS DARI DATABASE) */}
          {isFormatPenilaian ? (
            <div className="mb-4 text-xs font-serif leading-relaxed text-slate-900">
              <div className="space-y-1">
                <div className="flex">
                  <span className="w-36 font-normal text-slate-900 shrink-0">Nama Mahasiswa</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal text-slate-900 flex-1">
                    {resolvedVariables.nama_mahasiswa || studentInfo?.name || (isFormatPenilaianSempro ? 'Bagas Irawan' : 'Muhammad Zaid')}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal text-slate-900 shrink-0">NIM</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal text-slate-900 flex-1">
                    {resolvedVariables.nim || studentInfo?.nim || (isFormatPenilaianSempro ? '221.372.104' : '221.372.115')}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal text-slate-900 shrink-0">Judul Tugas Akhir</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal text-slate-900 flex-1 leading-relaxed">
                    {resolvedVariables.judul_tugas_akhir || resolvedVariables.topic_title || studentInfo?.judul_tugas_akhir || (isFormatPenilaianSempro ? 'EFEKTIVITAS KOMBINASI FLASHCARD DAN TALKING STICK PADA SISWA KELAS V PUTRA MITQ JAMILURRAHMAN' : 'Implementasi Pembelajaran Nahwu Kelas VIII C Salafiyah Wustho Islamic Centre Bin Baz Tahun Ajaran 2025/2026')}
                  </span>
                </div>
              </div>
            </div>
          ) : template.show_student_info ? (
            <div className="mb-4 p-3 bg-slate-50 border border-slate-300 rounded text-xs leading-relaxed">
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                {(template.student_bio_fields && template.student_bio_fields.length > 0
                  ? template.student_bio_fields
                  : defaultStudentBioFields
                ).map((field, idx) => {
                  const val =
                    resolvedVariables[field.key] ||
                    studentInfo?.[field.key] ||
                    studentInfo?.[field.key.replace('nama_mahasiswa', 'name')] ||
                    studentInfo?.[field.key.replace('program_studi', 'program')] ||
                    '-';
                  const isLongValue = String(val).length > 35;

                  return (
                    <div
                      key={idx}
                      className={`flex ${isLongValue ? 'col-span-2' : ''}`}
                    >
                      <span className="w-32 font-medium text-slate-600 shrink-0">
                        {field.label}
                      </span>
                      <span className="w-3 text-center shrink-0">:</span>
                      <span className="font-semibold text-slate-900 flex-1 break-words">
                        {val}
                      </span>
                    </div>
                  );
                })}

                {(!template.student_bio_fields || template.student_bio_fields.length === 0) &&
                  metadataItems.map((item, idx) => (
                    <div key={`meta_${idx}`} className="flex col-span-2">
                      <span className="w-32 font-medium text-slate-600 shrink-0">{item.label}</span>
                      <span className="w-3 text-center shrink-0">:</span>
                      <span className="text-slate-900 flex-1 font-medium">{item.value}</span>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}

          {/* 3.b TEKS NARASI / SURAT KETERANGAN */}
          {template.content_mode !== 'table_only' &&
            template.body_text_enabled !== false &&
            template.body_text_template &&
            !(isFormatBeritaAcaraSempro && children) && (
            template.body_text_template.includes('<') && template.body_text_template.includes('>') ? (
              <div
                className="my-3 text-xs sm:text-sm leading-relaxed text-slate-800 document-rich-content"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(
                    interpolateVariables(template.body_text_template, resolvedVariables),
                    { ADD_ATTR: ['data-borderless', 'border', 'align'] }
                  ),
                }}
              />
            ) : (
              <div className="my-3 text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-wrap text-justify">
                {interpolateVariables(template.body_text_template, resolvedVariables)}
              </div>
            )
          )}

          {/* 4. ISI UTAMA DOKUMEN (TABEL ATAU KONTEN DARI PROPS) */}
          {isFormatPenilaianSidang && !children ? (
            <div className="w-full my-2 font-serif text-slate-900">
              {/* TABEL FORMAT PENILAIAN RESMI (Persis Format Acuan) */}
              <table className="w-full border-collapse border border-slate-900 text-xs">
                <thead>
                  <tr className="border-b border-slate-900 text-slate-900 font-bold text-center">
                    <th className="border border-slate-900 py-1.5 px-2 w-12 text-center font-bold">NO</th>
                    <th className="border border-slate-900 py-1.5 px-3 text-center font-bold">
                      KOMPONEN PENILAIAN
                    </th>
                    <th className="border border-slate-900 py-1.5 px-3 w-32 text-center font-bold">
                      NILAI ANGKA
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {/* A. PENILAIAN DOKUMEN */}
                  <tr className="font-bold">
                    <td className="border border-slate-900 py-1 px-2 text-center font-bold">A</td>
                    <td className="border border-slate-900 py-1 px-3 font-bold uppercase">
                      PENILAIAN DOKUMEN
                    </td>
                    <td className="border border-slate-900 py-1 px-3"></td>
                  </tr>
                  {[
                    'Pemilihan dan perumusan masalah',
                    'Penggunaan bahasa',
                    'Keterkaitan studi kepustakaan dengan masalah',
                    'Kemutakhiran dan relevansi sumber acuan',
                    'Ketetapan penyajian sosial',
                    'Keaslian',
                    'Kesimpulan manfaat',
                  ].map((critName, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-900 py-1 px-2 text-center">{idx + 1}</td>
                      <td className="border border-slate-900 py-1 px-3">{critName}</td>
                      <td className="border border-slate-900 py-1 px-3 text-center font-mono font-medium"></td>
                    </tr>
                  ))}
                  {/* Baris Rata-rata A */}
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-slate-900 py-1 px-3 text-center font-bold">
                      Rata-rata
                    </td>
                    <td className="border border-slate-900 py-1 px-3 text-center font-mono font-bold"></td>
                  </tr>

                  {/* B. PENILAIAN UJIAN LISAN */}
                  <tr className="font-bold">
                    <td className="border border-slate-900 py-1 px-2 text-center font-bold">B</td>
                    <td className="border border-slate-900 py-1 px-3 font-bold uppercase">
                      PENILAIAN UJIAN LISAN
                    </td>
                    <td className="border border-slate-900 py-1 px-3"></td>
                  </tr>
                  {[
                    'Kemampuan mengungkap / menguraikan pendapat',
                    'Teknik presentasi',
                    'Keterbukaan terhadap pernyataan / saran penguji',
                    'Penguasaan materi',
                    'Kebenaran / ketetapan jawaban',
                    'Penampilan umum',
                  ].map((critName, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-900 py-1 px-2 text-center">{idx + 1}</td>
                      <td className="border border-slate-900 py-1 px-3">{critName}</td>
                      <td className="border border-slate-900 py-1 px-3 text-center font-mono font-medium"></td>
                    </tr>
                  ))}
                  {/* Baris Rata-rata B */}
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-slate-900 py-1 px-3 text-center font-bold">
                      Rata-rata
                    </td>
                    <td className="border border-slate-900 py-1 px-3 text-center font-mono font-bold"></td>
                  </tr>

                  {/* Baris Jumlah Rata-rata A & B */}
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-slate-900 py-1.5 px-3 text-center font-bold">
                      Jumlah Rata-rata A & B
                    </td>
                    <td className="border border-slate-900 py-1.5 px-3 text-center font-mono font-bold"></td>
                  </tr>
                </tbody>
              </table>

              {/* Teks Nilai Rata-rata akhir : (   ) */}
              <div className="my-2.5 text-xs font-bold text-slate-900">
                Nilai Rata-rata akhir : (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
              </div>

              {/* Bagian Bawah Dua Kolom (Skala Nilai & Pengesahan Penguji) */}
              <div className="grid grid-cols-2 gap-6 mt-4 pt-2 text-xs text-slate-900 break-inside-avoid page-break-inside-avoid">
                {/* Kolom Kiri: Tabel Rentang Skala Nilai */}
                <div className="space-y-1 font-mono text-[11px] leading-tight pt-1">
                  <div className="flex gap-3"><span className="w-6 font-bold">A</span><span>91 – 100</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">A-</span><span>81 – 90,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">B+</span><span>71 – 80,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">B</span><span>66 – 70,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">C+</span><span>61 – 65,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">D</span><span>46 – 60,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">E</span><span>0 – 45,99</span></div>
                </div>

                {/* Kolom Kanan: Pengesahan Penguji & Barcode */}
                <div className="flex flex-col items-center justify-between text-center min-h-[145px]">
                  <div>
                    <p className="text-xs">
                      {docSettings.default_city || 'Bantul'}, {resolvedDate || '22 Juni 2026'}
                    </p>
                    <p className="font-bold text-xs mt-0.5">Penguji 2</p>
                  </div>

                  <div className="my-1 h-14 flex items-center justify-center">
                    <div className="h-12 w-36 border-b border-dotted border-slate-400" />
                  </div>

                  <div>
                    <p className="font-bold text-xs underline decoration-dotted">
                      (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                    </p>
                  </div>

                  {/* Kotak Persegi Barcode / QR Code di Pojok Kanan Bawah Sesuai Gambar */}
                  {effectiveQr.enabled && verificationUrl && (
                    <div className="self-end mt-2 h-9 w-9 border border-slate-400 p-0.5 rounded flex items-center justify-center bg-white shadow-2xs">
                      <QRCodeSVG value={verificationUrl} size={32} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : isFormatPenilaianSempro && !children ? (
            <div className="w-full my-2 font-serif text-slate-900">
              {/* TABEL FORMAT PENILAIAN RESMI SEMINAR PROPOSAL */}
              <table className="w-full border-collapse border border-slate-900 text-xs">
                <thead>
                  <tr className="border-b border-slate-900 text-slate-900 font-bold text-center">
                    <th className="border border-slate-900 py-1.5 px-2 w-12 text-center font-bold">No</th>
                    <th className="border border-slate-900 py-1.5 px-3 text-center font-bold">
                      Kriteria Penilaian
                    </th>
                    <th className="border border-slate-900 py-1.5 px-3 w-20 text-center font-bold">
                      Bobot
                    </th>
                    <th className="border border-slate-900 py-1.5 px-3 w-24 text-center font-bold">
                      Nilai
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {/* 1. PENDAHULUAN */}
                  <tr>
                    <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">1</td>
                    <td className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-bold uppercase text-slate-900">PENDAHULUAN</div>
                      <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                        <li>- Ketajaman Perumusan Masalah</li>
                        <li>- Kesesuaian Tujuan Penelitian dengan Masalah Penelitian</li>
                        <li>- Manfaat Penelitian</li>
                      </ul>
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                      20
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                      {resolvedVariables.score_1 || resolvedVariables.score_sempro_crit_1 || ''}
                    </td>
                  </tr>

                  {/* 2. TINJAUAN PUSTAKA */}
                  <tr>
                    <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">2</td>
                    <td className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-bold uppercase text-slate-900">TINJAUAN PUSTAKA</div>
                      <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                        <li>- Relevansi dengan Masalah Penelitian</li>
                        <li>- Cara Mengutip</li>
                        <li>- Kemutakhiran Sumber Pustaka</li>
                        <li>- Cara Penyusunan Daftar Pustaka</li>
                      </ul>
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                      20
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                      {resolvedVariables.score_2 || resolvedVariables.score_sempro_crit_2 || ''}
                    </td>
                  </tr>

                  {/* 3. METODOLOGI PENELITIAN */}
                  <tr>
                    <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">3</td>
                    <td className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-bold uppercase text-slate-900">METODOLOGI PENELITIAN</div>
                      <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                        <li>- Kesesuaian Rancangan dengan Masalah Penelitian</li>
                        <li>- Ketepatan Instrumen Penelitian</li>
                        <li>- Ketepatan Metode Analisis Data</li>
                      </ul>
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                      30
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                      {resolvedVariables.score_3 || resolvedVariables.score_sempro_crit_3 || ''}
                    </td>
                  </tr>

                  {/* 4. LISAN */}
                  <tr>
                    <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">4</td>
                    <td className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-bold uppercase text-slate-900">LISAN</div>
                      <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                        <li>- Pemahaman Materi dan Kelancaran Presentasi</li>
                        <li>- Ketepatan dan Pemahaman Jawaban</li>
                      </ul>
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                      15
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                      {resolvedVariables.score_4 || resolvedVariables.score_sempro_crit_4 || ''}
                    </td>
                  </tr>

                  {/* 5. UMUM */}
                  <tr>
                    <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">5</td>
                    <td className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-bold uppercase text-slate-900">UMUM</div>
                      <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                        <li>- Sistematika Proposal</li>
                        <li>- Keterbacaan</li>
                        <li>- Penggunaan Bahasa</li>
                      </ul>
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                      15
                    </td>
                    <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                      {resolvedVariables.score_5 || resolvedVariables.score_sempro_crit_5 || ''}
                    </td>
                  </tr>

                  {/* Catatan Penguji */}
                  <tr>
                    <td colSpan={4} className="border border-slate-900 py-2 px-3 align-top">
                      <div className="font-normal text-slate-900">Catatan Penguji :</div>
                      <div className="min-h-[45px] mt-1 text-slate-800 whitespace-pre-wrap">
                        {resolvedVariables.catatan_penguji || resolvedVariables.catatan_revisi_penguji || ''}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Teks Nilai Rata-rata akhir */}
              <div className="my-3 text-xs font-bold text-slate-900">
                Nilai Rata-rata akhir : {
                  resolvedVariables.skor_akhir && resolvedVariables.skor_akhir !== '-'
                    ? `${resolvedVariables.skor_akhir} ( ${resolvedVariables.predikat_huruf || determineGradeFromScore(Number(resolvedVariables.skor_akhir) || 0).grade} )`
                    : '91 ( A )'
                }
              </div>

              {/* Bagian Bawah Dua Kolom (Skala Nilai & Pengesahan Penguji) */}
              <div className="grid grid-cols-2 gap-6 mt-4 pt-2 text-xs text-slate-900 break-inside-avoid page-break-inside-avoid">
                {/* Kolom Kiri: Tabel Rentang Skala Nilai */}
                <div className="space-y-1 font-mono text-[11px] leading-tight pt-1">
                  <div className="flex gap-3"><span className="w-6 font-bold">A</span><span>91 – 100</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">A-</span><span>81 – 90,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">B+</span><span>71 – 80,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">B</span><span>66 – 70,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">C+</span><span>61 – 65,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">D</span><span>46 – 60,99</span></div>
                  <div className="flex gap-3"><span className="w-6 font-bold">E</span><span>0 – 45,99</span></div>
                </div>

                {/* Kolom Kanan: Pengesahan Penguji & Barcode */}
                <div className="flex flex-col items-center justify-between text-center min-h-[145px]">
                  <div>
                    <p className="text-xs">
                      {docSettings.default_city || 'Bantul'}, {resolvedDate || '25 December 2025'}
                    </p>
                    <p className="font-bold text-xs mt-0.5">Penguji</p>
                  </div>

                  <div className="my-1 h-14 flex items-center justify-center">
                    {examinerSignatureUrl ? (
                      <img
                        src={examinerSignatureUrl}
                        alt="Tanda Tangan Penguji"
                        className="max-h-14 max-w-[140px] object-contain"
                      />
                    ) : (
                      <div className="h-12 w-36 border-b border-dotted border-slate-400" />
                    )}
                  </div>

                  <div>
                    <p className="font-bold text-xs underline decoration-dotted">
                      (&nbsp;{examinerName ? examinerName : '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0'}&nbsp;)
                    </p>
                  </div>

                  {/* Kotak Persegi Barcode / QR Code di Pojok Kanan Bawah Sesuai Gambar */}
                  {effectiveQr.enabled && verificationUrl && (
                    <div className="self-end mt-2 h-9 w-9 border border-slate-400 p-0.5 rounded flex items-center justify-center bg-white shadow-2xs">
                      <QRCodeSVG value={verificationUrl} size={32} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : isFormatBeritaAcaraSempro &&
            !children &&
            !(template.content_mode !== 'table_only' && template.body_text_enabled !== false && template.body_text_template) ? (
            <div className="w-full my-2 font-serif text-slate-900 text-xs space-y-3">
              {/* Paragraf Pembuka */}
              <p className="text-justify leading-relaxed">
                Pada hari ini telah dilangsungkan Seminar Proposal Tugas Akhir Program Studi{' '}
                {resolvedVariables.program_studi || studentInfo?.program || docSettings.program_name || 'Pendidikan Bahasa Arab'}{' '}
                {docSettings.institution_name || 'Sekolah Tinggi Ilmu Tarbiyah Madani'} untuk mahasiswa tersebut di bawah ini:
              </p>

              {/* Data Mahasiswa */}
              <div className="space-y-1.5 py-1">
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">Nama</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.nama_mahasiswa || studentInfo?.name || 'Bagas Irawan'}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">NIM</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.nim || studentInfo?.nim || '221.372.104'}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">Judul Tugas Akhir</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal uppercase flex-1 leading-relaxed">
                    {resolvedVariables.judul_tugas_akhir || resolvedVariables.topic_title || studentInfo?.judul_tugas_akhir || 'EFEKTIVITAS KOMBINASI FLASHCARD DAN TALKING STICK PADA SISWA KELAS V PUTRA MITQ JAMILURRAHMAN'}
                  </span>
                </div>
                <div className="flex pt-1">
                  <span className="w-36 font-normal shrink-0">Dengan Nilai</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.skor_akhir && resolvedVariables.skor_akhir !== '-'
                      ? `${resolvedVariables.skor_akhir} ( ${resolvedVariables.predikat_huruf || determineGradeFromScore(Number(resolvedVariables.skor_akhir) || 0).grade} )`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Jadwal Pelaksanaan */}
              <div className="space-y-1.5 py-1">
                <p className="italic">
                  Yang <em>Insya Allah</em> akan dilaksanakan pada:
                </p>
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">Tanggal</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.tanggal_ujian || resolvedDate || '25 December 2025'}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">Pukul</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.jam_ujian || '09.00-10.00'}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 font-normal shrink-0">Tempat</span>
                  <span className="w-4 text-center shrink-0">:</span>
                  <span className="font-normal flex-1">
                    {resolvedVariables.ruangan_ujian || 'Ruang Rapat Ketua STITMA'}
                  </span>
                </div>
              </div>

              {/* Tabel Tim Penguji */}
              <div className="space-y-2 pt-1">
                <p className="font-normal">Dengan Tim Penguji Seminar Proposal Sebagai berikut:</p>
                <table className="w-full border-collapse border border-slate-900 text-xs">
                  <thead>
                    <tr className="bg-slate-50/50">
                      <th className="border border-slate-900 py-1.5 px-2 w-12 text-center font-bold">No</th>
                      <th className="border border-slate-900 py-1.5 px-3 text-left font-bold">Nama</th>
                      <th className="border border-slate-900 py-1.5 px-3 w-36 text-center font-bold">Jabatan</th>
                      <th className="border border-slate-900 py-1.5 px-3 w-48 text-center font-bold">Tanda Tangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 py-2.5 px-2 text-center align-middle font-normal">1</td>
                      <td className="border border-slate-900 py-2.5 px-3 align-middle font-normal">
                        {resolvedVariables.nama_ketua_sidang || 'Zulkifli Hayad, M.Pd.'}
                      </td>
                      <td className="border border-slate-900 py-2.5 px-3 text-center align-middle font-normal">
                        Ketua Sidang
                      </td>
                      <td className="border border-slate-900 py-1.5 px-3 text-center align-middle">
                        {signaturesData?.chairperson?.signature_url ? (
                          <img
                            src={signaturesData.chairperson.signature_url}
                            alt="TTD Ketua Sidang"
                            className="h-10 max-w-[140px] mx-auto object-contain"
                          />
                        ) : (
                          <div className="h-8 w-36 border-b border-slate-900 mx-auto" />
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 py-2.5 px-2 text-center align-middle font-normal">2</td>
                      <td className="border border-slate-900 py-2.5 px-3 align-middle font-normal">
                        {examinerName || 'Dr. Syaiful Anam, M.Pd'}
                      </td>
                      <td className="border border-slate-900 py-2.5 px-3 text-center align-middle font-normal">
                        Penguji
                      </td>
                      <td className="border border-slate-900 py-1.5 px-3 text-center align-middle">
                        {examinerSignatureUrl ? (
                          <img
                            src={examinerSignatureUrl}
                            alt="TTD Penguji"
                            className="h-10 max-w-[140px] mx-auto object-contain"
                          />
                        ) : (
                          <div className="h-8 w-36 border-b border-slate-900 mx-auto" />
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Tanda Tangan Bawah (Penguji & Dosen Pembimbing) */}
              <div className="grid grid-cols-2 gap-8 mt-8 pt-4 text-xs font-serif break-inside-avoid page-break-inside-avoid">
                <div className="text-center flex flex-col items-center justify-between min-h-[140px]">
                  <div>
                    <p className="font-normal text-xs">Penguji,</p>
                  </div>
                  <div className="my-1 h-14 flex items-center justify-center">
                    {examinerSignatureUrl ? (
                      <img
                        src={examinerSignatureUrl}
                        alt="Tanda Tangan Penguji"
                        className="max-h-14 max-w-[140px] object-contain"
                      />
                    ) : (
                      <div className="h-12 w-36" />
                    )}
                  </div>
                  <div>
                    <p className="font-normal text-xs">
                      ({examinerName || resolvedVariables.nama_penguji_1 || 'Dr. Syaiful Anam, M.Pd'})
                    </p>
                  </div>
                </div>

                <div className="text-center flex flex-col items-center justify-between min-h-[140px]">
                  <div>
                    <p className="text-xs">{docSettings.default_city || 'Bantul'}, {resolvedDate || '25 December 2025'}</p>
                    <p className="font-normal text-xs mt-0.5">Dosen Pembimbing,</p>
                  </div>
                  <div className="my-1 h-14 flex items-center justify-center">
                    {signaturesData?.advisor_1?.signature_url || signaturesData?.kaprodi?.signature_url ? (
                      <img
                        src={signaturesData?.advisor_1?.signature_url || signaturesData?.kaprodi?.signature_url}
                        alt="Tanda Tangan Dosen Pembimbing"
                        className="max-h-14 max-w-[140px] object-contain"
                      />
                    ) : (
                      <div className="h-12 w-36" />
                    )}
                  </div>
                  <div>
                    <p className="font-normal text-xs">
                      ({signaturesData?.advisor_1?.name || signaturesData?.kaprodi?.name || resolvedVariables.nama_pembimbing_1 || 'Zulkifli Hayad, M.Pd.'})
                    </p>
                  </div>
                </div>
              </div>

              {/* 1 Barcode / QR Code Verifikasi Keabsahan Dokumen Digital */}
              {effectiveQr.enabled && effectiveQr.position === 'signature_side' && verificationUrl && (
                <div className="pt-3 flex justify-start items-center">
                  <div className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 bg-white shadow-2xs">
                    <QRCodeSVG
                      value={verificationUrl}
                      size={docSettings.qr_code_size === 'small' ? 40 : docSettings.qr_code_size === 'large' ? 60 : 48}
                      level="L"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : children ? (
            <div className="w-full my-2 document-content">
              {children}
            </div>
          ) : template.content_mode !== 'text_only' && template.table_enabled !== false ? (
            <div className="w-full my-2 document-content">
              {(template.columns && template.columns.length > 0) ? (
                <div className="w-full overflow-hidden my-2">
                  <table className="w-full border-collapse border border-slate-300 text-xs [page-break-inside:auto] [break-inside:auto]">
                    <thead className="table-header-group">
                      <tr className="bg-slate-100 font-semibold text-slate-800 [page-break-inside:avoid] [break-inside:avoid]">
                        {(template.columns || []).filter((c) => c.enabled !== false).map((c) => (
                          <th key={c.id} className="border border-slate-300 p-2 text-center text-xs">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="table-row-group">
                      {[1, 2, 3].map((rowIdx) => (
                        <tr key={rowIdx} className="hover:bg-slate-50/50 [page-break-inside:avoid] [break-inside:avoid]">
                          {(template.columns || []).filter((c) => c.enabled !== false).map((c) => (
                            <td key={c.id} className="border border-slate-300 p-2 text-center text-xs text-slate-700">
                              {getDummyValueForColumn(c.id, c.label, rowIdx)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 5. SUB-BAB CATATAN & TATA TERTIB */}
          {template.rules_note_enabled && template.rules_note_text && (
            <div className="my-4 p-2.5 bg-slate-50 border border-slate-200 rounded text-[10px] sm:text-xs text-slate-700 leading-normal break-inside-avoid page-break-inside-avoid">
              <p className="font-bold text-slate-900 mb-1">{template.rules_note_title}</p>
              <div className="whitespace-pre-line space-y-0.5">
                {template.rules_note_text}
              </div>
            </div>
          )}

          {/* 1 Barcode Verifikasi Keabsahan saat template tanpa blok tanda tangan terpisah memilih posisi "Di Bawah Konten / Samping Tanda Tangan" */}
          {!isFormatPenilaian &&
            !children &&
            enabledSignatures.length === 0 &&
            effectiveQr.enabled &&
            effectiveQr.position === 'signature_side' &&
            verificationUrl && (
              <div className="pt-3 flex justify-start items-center break-inside-avoid page-break-inside-avoid">
                <div className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 bg-white shadow-2xs">
                  <QRCodeSVG
                    value={verificationUrl}
                    size={docSettings.qr_code_size === 'small' ? 40 : docSettings.qr_code_size === 'large' ? 60 : 48}
                    level="L"
                  />
                </div>
              </div>
            )}

          {/* 6. BLOK TANDA TANGAN & PENGESAHAN (Mengalir proporsional beberapa cm setelah konten terakhir) */}
          {!isFormatPenilaian && enabledSignatures.length > 0 && (
            <div className={`${getSignatureSpacingClass(template.signature_spacing)} pt-2 break-inside-avoid page-break-inside-avoid text-xs signature-block`}>
              {template.show_signature_date !== false && docSettings.show_signature_date !== false && (
                <div className={`text-xs text-slate-800 mb-1.5 ${
                  enabledSignatures.length === 1 && singleAlign === 'right'
                    ? 'flex justify-end pr-2 sm:pr-8'
                    : enabledSignatures.length === 1 && singleAlign === 'left'
                    ? 'flex justify-start pl-2 sm:pl-8'
                    : enabledSignatures.length === 1 && singleAlign === 'center'
                    ? 'text-center'
                    : 'text-right'
                }`}>
                  <div className={enabledSignatures.length === 1 ? 'min-w-[140px] max-w-[200px] text-center' : 'text-right'}>
                    {docSettings.default_city || 'Bantul'}, {resolvedDate}
                  </div>
                </div>
              )}

              {/* Grid Tanda Tangan */}
              <div className={`flex flex-wrap items-start gap-6 pt-1 text-center ${signatureLayoutClass}`}>
                {/* Stempel QR Code Verifikasi di Samping Tanda Tangan */}
                {effectiveQr.enabled && effectiveQr.position === 'signature_side' && (
                  <div className="min-w-[100px] max-w-[145px] flex flex-col items-center justify-center p-2 rounded-lg border border-slate-300 bg-white/80 print:bg-transparent text-center self-center signature-block shadow-2xs">
                    <QRCodeSVG
                      value={verificationUrl}
                      size={
                        docSettings.qr_code_size === 'small' ? 72 :
                        docSettings.qr_code_size === 'large' ? 112 : 92
                      }
                      level="L"
                      includeMargin={false}
                    />
                    {docSettings.qr_code_show_label !== false && (
                      <span className="text-[8px] text-slate-600 font-medium mt-1 leading-tight text-center max-w-[110px]">
                        Pindai untuk verifikasi keaslian
                      </span>
                    )}
                  </div>
                )}

                {(template.signatures || [])
                  .filter((s) => s.enabled)
                  .map((sig) => {
                    // Resolusi data tanda tangan secara cerdas berdasarkan ID, role_type, atau role_label
                    const getResolvedBaseData = (): DocumentSignatureData => {
                      if (!signaturesData) return { name: '' };
                      if (signaturesData[sig.id]) return signaturesData[sig.id];
                      if (sig.role_type && signaturesData[sig.role_type]) return signaturesData[sig.role_type];

                      const roleType = (sig.role_type || '').toLowerCase();
                      const roleLabel = (sig.role_label || '').toLowerCase();
                      const idLower = (sig.id || '').toLowerCase();

                      // Dosen Pembimbing 1 / Utama
                      if (
                        roleType === 'advisor_1' ||
                        idLower.includes('advisor_1') ||
                        idLower.includes('pembimbing_1') ||
                        idLower.includes('pembimbing1') ||
                        roleLabel.includes('pembimbing 1') ||
                        roleLabel.includes('pembimbing i') ||
                        roleLabel.includes('pembimbing utama')
                      ) {
                        return signaturesData['advisor_1'] || signaturesData['advisor1'] || { name: '' };
                      }

                      // Dosen Pembimbing 2 / Pendamping
                      if (
                        roleType === 'advisor_2' ||
                        idLower.includes('advisor_2') ||
                        idLower.includes('pembimbing_2') ||
                        idLower.includes('pembimbing2') ||
                        roleLabel.includes('pembimbing 2') ||
                        roleLabel.includes('pembimbing ii') ||
                        roleLabel.includes('pembimbing pendamping')
                      ) {
                        return signaturesData['advisor_2'] || signaturesData['advisor2'] || { name: '' };
                      }

                      // Kaprodi / Ketua Program Studi
                      if (
                        roleType === 'kaprodi' ||
                        idLower.includes('kaprodi') ||
                        roleLabel.includes('kaprodi') ||
                        roleLabel.includes('ketua program studi') ||
                        roleLabel.includes('ketua prodi')
                      ) {
                        return signaturesData['kaprodi'] || { name: '' };
                      }

                      // Dekan Fakultas
                      if (
                        roleType === 'dekan' ||
                        idLower.includes('dekan') ||
                        roleLabel.includes('dekan')
                      ) {
                        return signaturesData['dekan'] || { name: '' };
                      }

                      // Mahasiswa
                      if (
                        roleType === 'student' ||
                        idLower.includes('student') ||
                        idLower.includes('mahasiswa') ||
                        roleLabel.includes('mahasiswa') ||
                        roleLabel.includes('pemohon')
                      ) {
                        return signaturesData['student'] || { name: '' };
                      }

                      // DPA (Dosen Pembimbing Akademik)
                      if (
                        roleType === 'dpa' ||
                        idLower.includes('dpa') ||
                        roleLabel.includes('pembimbing akademik') ||
                        roleLabel.includes('perwalian')
                      ) {
                        return signaturesData['dpa'] || { name: '' };
                      }

                      return { name: '' };
                    };

                    const baseData = getResolvedBaseData();
                    const isKaprodi =
                      sig.id === 'kaprodi' ||
                      (sig as any).role_type === 'kaprodi' ||
                      (sig.role_label || '').toLowerCase().includes('kaprodi') ||
                      (sig.role_label || '').toLowerCase().includes('ketua pro');

                    const isDekan =
                      sig.id === 'dekan' ||
                      (sig as any).role_type === 'dekan' ||
                      (sig.role_label || '').toLowerCase().includes('dekan');

                    const resolvedName =
                      baseData.name ||
                      sig.custom_name ||
                      (isKaprodi
                        ? docSettings.kaprodi_name || 'Ketua Program Studi'
                        : isDekan
                        ? docSettings.dekan_name || 'Dekan Fakultas'
                        : '..................................');

                    const resolvedIdNumber =
                      baseData.id_number ||
                      sig.custom_id_number ||
                      (isKaprodi ? docSettings.kaprodi_nidn : isDekan ? docSettings.dekan_nidn : undefined);

                    // Tanda tangan digital hanya tertera JIKA:
                    // 1. Dokumen sedang di-preview di customizer (isPreview), ATAU
                    // 2. baseData.is_approved bernilai true (telah disahkan secara resmi oleh pemegang akun)
                    const isApproved = isPreview || baseData.is_approved === true;

                    let signatureImg: string | null = null;
                    if (sig.use_digital_signature && isApproved) {
                      const resolvedSignatureUrl =
                        baseData.signature_url ||
                        (isKaprodi ? docSettings.kaprodi_signature_url : isDekan ? docSettings.dekan_signature_url : undefined);
                      signatureImg = resolvedSignatureUrl || baseData.paraf_url || null;
                    }

                    return (
                      <div key={sig.id} className="min-w-[140px] max-w-[200px] flex flex-col items-center signature-block">
                        {sig.signer_status && sig.signer_status !== 'pemohon' && (
                          <p className="text-[10px] uppercase font-semibold text-slate-500 mb-0.5">
                            {sig.signer_status === 'mengetahui' ? 'Mengetahui,' : 'Menyetujui,'}
                          </p>
                        )}
                        <p className="text-xs text-slate-800 mb-1 font-medium whitespace-pre-line">
                          {interpolateVariables(sig.role_label || '', resolvedVariables).replace(/,\s*$/, '')}
                        </p>

                        {/* Kotak Gambar Tanda Tangan */}
                        <div className="h-16 w-32 flex items-center justify-center my-1 relative">
                          {signatureImg ? (
                            <img
                              src={signatureImg}
                              alt="Tanda Tangan"
                              className="max-h-14 max-w-full object-contain filter drop-shadow-sm"
                            />
                          ) : (
                            <div className="h-12 w-full flex items-end justify-center">
                              <span className="text-[10px] text-slate-300 italic">(tanda tangan)</span>
                            </div>
                          )}
                        </div>

                        {/* Nama & NIP/NIM */}
                        <p className="font-bold text-slate-900 text-xs border-b border-slate-900 pb-0.5 px-1 inline-block">
                          {resolvedName}
                        </p>
                        {resolvedIdNumber && (() => {
                          const isStudent =
                            sig.id === 'student' ||
                            sig.role_type === 'student' ||
                            (sig.role_label || '').toLowerCase().includes('mahasiswa');
                          const prefix = isStudent ? 'NIM' : 'NIDN';
                          const cleanId = String(resolvedIdNumber).replace(/^(nidn|nim|nip|nuptk)[\s.:]*/i, '');
                          return (
                            <p className="text-[10px] text-slate-600 mt-0.5">
                              {prefix}. {cleanId}
                            </p>
                          );
                        })()}
                      </div>
                    );
                  })}
              </div>

              {/* 6.b TEMBUSAN (CARBON COPY / CC) */}
              {template.copies_enabled && template.copies_list && template.copies_list.length > 0 && (
                <div className="mt-5 pt-3 border-t text-[10px] text-slate-600 break-inside-avoid page-break-inside-avoid signature-block">
                  <p className="font-semibold text-slate-800 mb-1">Tembusan disampaikan kepada Yth:</p>
                  <ol className="list-decimal list-inside space-y-0.5 pl-1">
                    {template.copies_list.map((item, idx) => (
                      <li key={idx} className="text-slate-700">{item}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>

        {/* QR CODE BAWAH (Pojok Kiri Atas Footer / Pojok Kanan Bawah) */}
        {!isFormatPenilaian &&
          effectiveQr.enabled &&
          (effectiveQr.position === 'footer_left' || effectiveQr.position === 'bottom_right') &&
          verificationUrl && (
          <div
            className={`mt-auto flex items-end z-10 break-inside-avoid page-break-inside-avoid ${
              effectiveQr.position === 'bottom_right' ? 'justify-end' : 'justify-start'
            } ${
              isPortrait
                ? 'mb-[10mm] print:mb-[10mm]'
                : 'mb-[4mm] print:mb-[4mm]'
            }`}
          >
            <div className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 bg-white/95 print:bg-transparent print:border-slate-400 shadow-xs">
              <QRCodeSVG
                value={verificationUrl}
                size={
                  docSettings.qr_code_size === 'small' ? 52 :
                  docSettings.qr_code_size === 'large' ? 84 : 68
                }
                level="L"
                includeMargin={false}
              />
            </div>
          </div>
        )}

        {/* 7. FOOTER RESMI DOKUMEN */}
        {docSettings.footer_enabled && template.show_footer !== false && (
          <div
            className={`break-inside-avoid page-break-inside-avoid print-footer ${
              docSettings.footer_mode === 'image' && footerBanner.fullBleed
                ? 'footer-full-bleed overflow-hidden'
                : 'pt-2.5 border-t border-slate-300'
            }`}
            style={
              docSettings.footer_mode === 'image' && footerBanner.fullBleed
                ? {
                    marginBottom: `-${effectiveMarginBottom}mm`,
                    marginLeft: `-${effectiveMarginLeft}mm`,
                    marginRight: `-${effectiveMarginRight}mm`,
                    width: `calc(100% + ${effectiveMarginLeft + effectiveMarginRight}mm)`,
                    maxWidth: `calc(100% + ${effectiveMarginLeft + effectiveMarginRight}mm)`,
                  }
                : undefined
            }
          >
            {docSettings.footer_mode === 'text' ? (
              <div className="text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                <p className="max-w-md truncate">{docSettings.footer_text}</p>
                {docSettings.show_page_number && (
                  <span className="font-medium">{docSettings.footer_watermark_text || 'Dokumen Sah Akademik'}</span>
                )}
              </div>
            ) : footerBanner.imageUrl ? (
              <div className="relative w-full">
                <img
                  src={footerBanner.imageUrl}
                  alt="Footer"
                  className={`w-full block ${
                    footerBanner.heightMode === 'auto'
                      ? 'h-auto'
                      : 'object-cover object-bottom'
                  }`}
                  style={
                    footerBanner.heightMode === 'auto'
                      ? undefined
                      : { height: `${footerBanner.heightMm}mm` }
                  }
                />
                {docSettings.show_page_number && (
                  <div className="absolute bottom-1 right-3 text-[9px] text-slate-600 bg-white/80 px-1.5 py-0.5 rounded shadow-xs print:bg-transparent">
                    {docSettings.footer_watermark_text || 'Dokumen Sah Akademik'}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
