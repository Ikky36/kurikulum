import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  UniversalDocumentContainer,
  DocumentSignatureData,
  buildDocumentVerificationUrl,
  resolveEffectiveQrPlacement,
} from './UniversalDocumentContainer';
import { QRCodeSVG } from 'qrcode.react';
import { useDocumentTemplatesConfig, SingleDocumentTemplate } from '@/lib/documentTemplateTypes';
import { useDocumentSettings } from '@/lib/documentSettings';
import { useTaRubricsConfig, determineGradeFromScore, extractStudentInfoFromSeminar } from '@/lib/taAssessmentTypes';
import { FileText, Award, FileCheck, Calendar, Printer, CheckCircle2 } from 'lucide-react';

export interface SeminarDocumentViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seminar: any;
  initialDocType?: 'berita_acara' | 'lembar_nilai' | 'surat_tugas' | 'jadwal_sidang';
}

export const SeminarDocumentViewerModal: React.FC<SeminarDocumentViewerModalProps> = ({
  open,
  onOpenChange,
  seminar,
  initialDocType = 'berita_acara',
}) => {
  const [activeDocType, setActiveDocType] = useState<'berita_acara' | 'lembar_nilai' | 'surat_tugas' | 'jadwal_sidang'>(initialDocType);
  const [selectedExaminerIndex, setSelectedExaminerIndex] = useState<number | 'rekap'>(0);

  useEffect(() => {
    if (open && initialDocType) {
      setActiveDocType(initialDocType);
    }
  }, [open, initialDocType]);
  const { templatesMap, getTemplate } = useDocumentTemplatesConfig();
  const { settings: docSettings } = useDocumentSettings();
  const { getRubric } = useTaRubricsConfig();

  if (!seminar) return null;

  const isSempro = seminar.type === 'sempro';
  const submission = seminar.ta_submissions;
  const resolvedStudent = extractStudentInfoFromSeminar(seminar);
  const student = {
    full_name: resolvedStudent.fullName,
    nim: resolvedStudent.nim,
    program: resolvedStudent.program,
    ...submission?.profiles,
  };
  const examiners = Array.isArray(seminar.ta_examiners) ? seminar.ta_examiners : [];

  // 1. Resolve active template code
  let targetTemplateCode = 'berita_acara_sempro';
  if (activeDocType === 'berita_acara') {
    targetTemplateCode = isSempro ? 'berita_acara_sempro' : 'berita_acara_sidang';
  } else if (activeDocType === 'lembar_nilai') {
    targetTemplateCode = isSempro ? 'lembar_nilai_sempro' : 'lembar_nilai_sidang';
  } else if (activeDocType === 'surat_tugas') {
    targetTemplateCode = isSempro ? 'surat_tugas_sempro' : 'surat_tugas_sidang';
  } else if (activeDocType === 'jadwal_sidang') {
    targetTemplateCode = isSempro ? 'jadwal_sempro' : 'jadwal_sidang_munaqosyah';
  }

  const baseTemplate: SingleDocumentTemplate =
    templatesMap[targetTemplateCode] || getTemplate(targetTemplateCode, 'tugas_akhir');

  // Format Date helpers
  let dayStr = 'Senin';
  let dateFormatted = '-';
  let shortDateFormatted = '-';
  let timeStr = '09:00';
  if (seminar.schedule_date) {
    const d = new Date(seminar.schedule_date);
    dayStr = d.toLocaleDateString('id-ID', { weekday: 'long' });
    dateFormatted = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    shortDateFormatted = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
  }

  let deadlineFormatted = '-';
  if (seminar.revision_deadline) {
    const d = new Date(seminar.revision_deadline);
    deadlineFormatted = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  // Result Status Label
  let statusKelulusanLabel = 'Lulus dengan Revisi';
  if (seminar.result_status === 'lulus_tanpa_revisi') statusKelulusanLabel = 'LULUS MURNI (TANPA REVISI)';
  else if (seminar.result_status === 'lulus_revisi_ringan') statusKelulusanLabel = 'LULUS DENGAN REVISI RINGAN';
  else if (seminar.result_status === 'lulus_revisi_berat') statusKelulusanLabel = 'LULUS DENGAN REVISI SUBSTANSIAL';
  else if (seminar.result_status === 'mengulang') statusKelulusanLabel = 'TIDAK LULUS (MENGULANG SIDANG)';

  // Compile revision notes
  const compiledNotes = examiners
    .filter((e: any) => e.revision_notes && e.revision_notes.trim())
    .map((e: any, i: number) => `${i + 1}. [${e.role} - ${e.examiner_name || e.profiles?.full_name || 'Penguji'}]: ${e.revision_notes}`)
    .join('\n');

  // List of examiners string
  const examinerNamesStr = examiners
    .map((e: any, i: number) => `${i + 1}. ${e.examiner_name || e.profiles?.full_name || 'Dosen Penguji'} (${e.role})`)
    .join(', ');

  // Rubric config for Lembar Nilai
  const rubric = getRubric(seminar.type);
  const criteria = rubric.criteria || [];

  // Generate dynamic signatures structure based on actual committee
  const dynamicSignatures = [];
  const signaturesData: Record<string, DocumentSignatureData> = {};

  if (activeDocType === 'surat_tugas') {
    // Surat Tugas signed by Kaprodi / Dekan
    const prodiName = student?.program || docSettings.program_name || 'Pendidikan Bahasa Arab';
    dynamicSignatures.push({
      id: 'kaprodi',
      role_label: `Kaprodi ${prodiName}`,
      enabled: true,
      use_digital_signature: true,
    });
    signaturesData['kaprodi'] = {
      name: docSettings.kaprodi_name || 'Zulkifli Hayad, M.Pd.',
      id_number: docSettings.kaprodi_nidn || '2127099202',
      signature_url: docSettings.kaprodi_signature_url,
      signed_at: seminar.schedule_date || new Date().toISOString(),
      is_approved: true,
    };
  } else {
    // Berita Acara & Lembar Nilai: Chairperson + All Examiners + Kaprodi
    // 1. Ketua Sidang
    const chairName = seminar.chairperson_name || seminar.chairperson?.full_name || 'Ketua Sidang';
    dynamicSignatures.push({
      id: 'chairperson',
      role_label: 'Ketua Sidang',
      enabled: true,
      use_digital_signature: true,
      signer_status: 'mengetahui' as const,
    });
    signaturesData['chairperson'] = {
      name: chairName,
      id_number: seminar.chairperson_nip || seminar.chairperson?.nip || '',
      signature_url: seminar.chairperson_signature_url,
      signed_at: seminar.chairperson_signed_at,
      is_approved: !!seminar.chairperson_signed_at,
    };

    // 2. All Examiners
    examiners.forEach((ex: any, idx: number) => {
      const exKey = `examiner_${idx}`;
      const exName = ex.examiner_name || ex.profiles?.full_name || `Penguji ${idx + 1}`;
      dynamicSignatures.push({
        id: exKey,
        role_label: ex.role || `Penguji ${idx + 1}`,
        enabled: true,
        use_digital_signature: true,
        signer_status: 'menyetujui' as const,
      });
      signaturesData[exKey] = {
        name: exName,
        id_number: ex.examiner_nip || ex.profiles?.nip || '',
        signature_url: ex.signature_url,
        signed_at: ex.signed_at,
        is_approved: !!ex.signed_at,
      };
    });

    // 3. Kaprodi
    dynamicSignatures.push({
      id: 'kaprodi',
      role_label: 'Ketua Program Studi',
      enabled: true,
      use_digital_signature: true,
      signer_status: 'mengetahui' as const,
    });
    signaturesData['kaprodi'] = {
      name: docSettings.kaprodi_name || 'Ketua Program Studi',
      id_number: docSettings.kaprodi_nidn || '',
      signature_url: docSettings.kaprodi_signature_url,
      signed_at: seminar.chairperson_signed_at || seminar.schedule_date,
      is_approved: !!seminar.chairperson_signed_at,
    };
  }

  const isCustomSemproBeritaAcara = activeDocType === 'berita_acara' && isSempro;
  const isIndividualExaminerSheet = activeDocType === 'lembar_nilai' && selectedExaminerIndex !== 'rekap';
  const activeExaminer = isIndividualExaminerSheet && examiners.length > 0
    ? (examiners[selectedExaminerIndex as number] || examiners[0])
    : null;

  const advisors = Array.isArray(submission?.ta_advisors) ? submission.ta_advisors : [];
  const advisor1 = advisors.find((a: any) => a.role === 'Pembimbing 1' || a.role?.includes('1')) || advisors[0];
  const pembimbingName = advisor1?.profiles?.full_name || 'Zulkifli Hayad, M.Pd.';
  const pembimbingSignature = advisor1?.profiles?.signature_url;
  const pembimbingNip = advisor1?.profiles?.nip || '';

  const primaryExaminer = examiners.find((e: any) => e.role?.toLowerCase().includes('penguji')) || examiners[0];
  const pengujiName = primaryExaminer?.examiner_name || primaryExaminer?.profiles?.full_name || 'Dr. Syaiful Anam, M.Pd';
  const pengujiSignature = primaryExaminer?.signature_url;
  const pengujiNip = primaryExaminer?.examiner_nip || primaryExaminer?.profiles?.nip || '';

  const isCustomSemproSuratTugas = activeDocType === 'surat_tugas' && isSempro;
  const isCustomSidangBeritaAcara = activeDocType === 'berita_acara' && !isSempro;
  const isCustomSidangSuratTugas = activeDocType === 'surat_tugas' && !isSempro;
  const isJadwalSidang = activeDocType === 'jadwal_sidang';

  // Penugasan Penguji rows for Surat Tugas
  const chairName = seminar.chairperson_name || seminar.chairperson?.full_name || (isSempro ? 'M. Husni Arsyad, S.Hum., M.Pd.' : 'Dr. Syaiful Anam, M.Pd.');
  const examiner1Name = examiners[0]?.examiner_name || examiners[0]?.profiles?.full_name || (isSempro ? 'Dr. Syaiful Anam, M.Pd., M.Pd.I.' : 'Ibnu Fitrianto, M.Pd.');
  const examiner2Name = examiners[1]?.examiner_name || examiners[1]?.profiles?.full_name || 'M. Husni Arsyad, S.Hum., M.Pd.';
  const nameCellAlign = ' text-align: center;';
  let penugasanRows = `
    <tr>
      <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">1</td>
      <td style="border: 1px solid #1e293b; padding: 6px 10px;${nameCellAlign}">${chairName}</td>
      <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Ketua Sidang</td>
    </tr>
  `;

  if (examiners.length > 0) {
    examiners.forEach((ex: any, idx: number) => {
      const exName = ex.examiner_name || ex.profiles?.full_name || `Dosen Penguji ${idx + 1}`;
      const roleLabel = examiners.length > 1 ? `Penguji ${idx + 1}` : 'Penguji';
      penugasanRows += `
        <tr>
          <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">${idx + 2}</td>
          <td style="border: 1px solid #1e293b; padding: 6px 10px;${nameCellAlign}">${exName}</td>
          <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">${ex.role || roleLabel}</td>
        </tr>
      `;
    });
  } else {
    penugasanRows += isSempro
      ? `
        <tr>
          <td style="border: 1px solid #1e293b; padding: 6px; text-align: center;">2</td>
          <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Dr. Syaiful Anam, M.Pd., M.Pd.I.</td>
          <td style="border: 1px solid #1e293b; padding: 6px 10px; text-align: center;">Penguji</td>
        </tr>
      `
      : `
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
      `;
  }

  const scheduleTimeText = timeStr ? `${timeStr} - Selesai` : (isSempro ? '08.00 - Selesai' : '10.10 - Selesai');
  const scheduleRoomText = seminar.room || 'Ruang Sidang Lt.2 Masjid';
  const kepadaYthList = [
    chairName,
    ...(examiners.length > 0
      ? examiners.map((e: any) => e.examiner_name || e.profiles?.full_name).filter(Boolean)
      : isSempro
      ? [examiner1Name]
      : [examiner1Name, examiner2Name]),
  ].join('<br />');

  const jadwalDateCell = shortDateFormatted !== '-' ? shortDateFormatted : dateFormatted;
  const jadwalSemproRows = `
    <tr>
      <td style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; vertical-align: middle;">1</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${jadwalDateCell}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${scheduleTimeText}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${scheduleRoomText}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${student?.nim || '-'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${student?.full_name || 'Mahasiswa'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center; vertical-align: middle; line-height: 1.4;">${submission?.title || '-'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${examiner1Name}</td>
    </tr>
  `;

  const jadwalSidangRows = `
    <tr>
      <td style="border: 1px solid #1e293b; padding: 5px 4px; text-align: center; vertical-align: middle;">1</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${jadwalDateCell}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${scheduleTimeText}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${scheduleRoomText}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${student?.nim || '-'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${student?.full_name || 'Mahasiswa'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 8px; text-align: center; vertical-align: middle; line-height: 1.4;">${submission?.title || '-'}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${examiner1Name}</td>
      <td style="border: 1px solid #1e293b; padding: 5px 6px; text-align: center; vertical-align: middle;">${examiner2Name}</td>
    </tr>
  `;

  const defaultNomorSurat = `${isSempro ? '171/q.a/B/STITMA/XI' : '147/q.a/B/STITMA/XI'}/${new Date().getFullYear()}`;
  const nomorSurat = seminar.decree_number || seminar.letter_number || defaultNomorSurat;

  // Template override with dynamic committee signatures
  const templateOverride: SingleDocumentTemplate = {
    ...baseTemplate,
    document_title: isCustomSemproBeritaAcara
      ? baseTemplate.document_title || 'BERITA ACARA SEMINAR PROPOSAL TUGAS AKHIR'
      : isCustomSidangBeritaAcara
      ? baseTemplate.document_title || 'BERITA ACARA MUNAQOSYAH TUGAS AKHIR'
      : activeDocType === 'lembar_nilai'
      ? 'FORMAT PENILAIAN'
      : isCustomSemproSuratTugas
      ? baseTemplate.document_title || 'SURAT TUGAS MENGUJI SEMINAR PROPOSAL TUGAS AKHIR'
      : isCustomSidangSuratTugas
      ? baseTemplate.document_title || 'SURAT TUGAS MENGUJI MUNAQOSYAH TUGAS AKHIR'
      : isJadwalSidang
      ? baseTemplate.document_title || (isSempro ? 'JADWAL SEMINAR PROPOSAL TUGAS AKHIR' : 'JADWAL SIDANG MUNAQOSYAH TUGAS AKHIR')
      : baseTemplate.document_title,
    document_subtitle: isCustomSemproBeritaAcara
      ? baseTemplate.document_subtitle ?? `Program Studi ${student?.program || docSettings.program_name || 'Pendidikan Bahasa Arab'}\n${docSettings.institution_line_2 || 'Sekolah Tinggi Ilmu Tarbiyah Madani'}`
      : activeDocType === 'lembar_nilai'
      ? ''
      : (isCustomSemproSuratTugas || isCustomSidangSuratTugas)
      ? baseTemplate.document_subtitle ?? `Nomor: ${nomorSurat}`
      : baseTemplate.document_subtitle,
    show_kop: true,
    show_footer: true,
    show_student_info:
      !isCustomSemproBeritaAcara &&
      !isCustomSidangBeritaAcara &&
      !isJadwalSidang &&
      activeDocType !== 'lembar_nilai' &&
      !isCustomSemproSuratTugas &&
      !isCustomSidangSuratTugas,
    rules_note_enabled: (isCustomSemproBeritaAcara || isCustomSidangBeritaAcara || isJadwalSidang) ? false : baseTemplate.rules_note_enabled,
    rules_note_title: (isCustomSemproBeritaAcara || isCustomSidangBeritaAcara || isJadwalSidang) ? '' : baseTemplate.rules_note_title,
    rules_note_text: (isCustomSemproBeritaAcara || isCustomSidangBeritaAcara || isJadwalSidang) ? '' : baseTemplate.rules_note_text,
    single_signature_align: 'right',
    student_bio_fields: activeDocType === 'lembar_nilai'
      ? [
          { key: 'nama_mahasiswa', label: 'Nama Mahasiswa' },
          { key: 'nim', label: 'NIM' },
          { key: 'judul_tugas_akhir', label: 'Judul Tugas Akhir' },
        ]
      : baseTemplate.student_bio_fields,
    signatures: (isIndividualExaminerSheet || isCustomSemproBeritaAcara || isCustomSidangBeritaAcara || isJadwalSidang) ? [] : dynamicSignatures,
  };

  const formattedScoreVal =
    seminar.final_score !== null && seminar.final_score !== undefined
      ? `${seminar.final_score} ( ${seminar.final_grade || determineGradeFromScore(Number(seminar.final_score) || 0, 66).grade} )`
      : '';

  // Variables for interpolation
  const variables = {
    nama_mahasiswa: student?.full_name || 'Mahasiswa',
    nim: student?.nim || '-',
    program_studi: student?.program || docSettings.program_name || 'Pendidikan Bahasa Arab',
    judul_tugas_akhir: submission?.title || '-',
    hari_ujian: dayStr,
    tanggal_ujian: dateFormatted,
    jam_ujian: scheduleTimeText,
    ruangan_ujian: scheduleRoomText,
    skor_akhir: seminar.final_score !== null && seminar.final_score !== undefined ? String(seminar.final_score) : '-',
    predikat_huruf: seminar.final_grade || 'Lulus',
    nilai_sidang: formattedScoreVal,
    nilai_sempro: formattedScoreVal,
    status_kelulusan: statusKelulusanLabel,
    batas_waktu_revisi: deadlineFormatted,
    catatan_revisi_penguji: compiledNotes || 'Naskah disetujui tanpa catatan perbaikan.',
    nama_ketua_sidang: chairName,
    nama_penguji_1: examiner1Name,
    nama_penguji_2: examiner2Name,
    daftar_nama_penguji: examinerNamesStr,
    tabel_penugasan_penguji: penugasanRows,
    daftar_kepada_yth: kepadaYthList,
    tabel_jadwal_sempro: jadwalSemproRows,
    tabel_jadwal_sidang: jadwalSidangRows,
    status_revisi: '-',
    tahun_akademik: submission?.academic_year || '2026/2027',
    kota_institusi: docSettings.default_city || 'Bantul',
    nama_kampus: 'Sekolah Tinggi Ilmu Tarbiyah Madani',
    nomor_surat: nomorSurat,
  };

  const studentInfo = {
    name: student?.full_name,
    nim: student?.nim,
    program: student?.program || docSettings.program_name,
    judul_tugas_akhir: submission?.title,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-5xl max-h-[96vh] p-3 sm:p-5 flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-900">
        {/* Document Selector Header */}
        <div className="flex flex-col gap-2 pb-2 border-b bg-background p-3 rounded-lg print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase text-muted-foreground">Pilih Dokumen:</span>
              <div className="inline-flex flex-wrap rounded-lg border bg-muted/60 p-0.5 gap-0.5">
                <Button
                  variant={activeDocType === 'berita_acara' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDocType('berita_acara')}
                  className="h-7 text-xs gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Berita Acara
                </Button>
                <Button
                  variant={activeDocType === 'lembar_nilai' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDocType('lembar_nilai')}
                  className="h-7 text-xs gap-1.5"
                >
                  <Award className="w-3.5 h-3.5" />
                  Lembar Nilai Rubrik
                </Button>
                <Button
                  variant={activeDocType === 'surat_tugas' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDocType('surat_tugas')}
                  className="h-7 text-xs gap-1.5"
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  Surat Tugas
                </Button>
                <Button
                  variant={activeDocType === 'jadwal_sidang' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDocType('jadwal_sidang')}
                  className="h-7 text-xs gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  {isSempro ? 'Jadwal Sempro' : 'Jadwal Sidang'}
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {isSempro ? 'Seminar Proposal' : 'Sidang Munaqasyah'}
              </Badge>
            </div>
          </div>

          {/* Sub-selector Penguji jika Lembar Nilai */}
          {activeDocType === 'lembar_nilai' && examiners.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t">
              <span className="text-[11px] font-bold text-muted-foreground uppercase shrink-0">
                Pilih Format Lembar:
              </span>
              {examiners.map((ex: any, idx: number) => {
                const exName = ex.examiner_name || ex.profiles?.full_name || `Penguji ${idx + 1}`;
                return (
                  <Button
                    key={idx}
                    variant={selectedExaminerIndex === idx ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedExaminerIndex(idx)}
                    className="h-6 text-[11px] px-2.5 shrink-0"
                  >
                    {ex.role || `Penguji ${idx + 1}`}: {exName}
                  </Button>
                );
              })}
              <Button
                variant={selectedExaminerIndex === 'rekap' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedExaminerIndex('rekap')}
                className="h-6 text-[11px] px-2.5 shrink-0"
              >
                Rekapitulasi Semua Penguji
              </Button>
            </div>
          )}
        </div>

        {/* Scrollable Document Container */}
        <div className="flex-1 overflow-y-auto pt-2 flex justify-center">
          <UniversalDocumentContainer
            templateCode={targetTemplateCode}
            templateOverride={templateOverride}
            containerId={`printable-ta-${seminar.id}`}
            documentId={seminar.id}
            documentDate={seminar.chairperson_signed_at || seminar.schedule_date || seminar.created_at}
            verificationData={{
              id: seminar.id,
              docType: targetTemplateCode,
              docTitle: baseTemplate?.document_title,
              studentName: student?.full_name,
              studentNim: student?.nim,
              studentProgram: student?.program || docSettings.program_name,
              topicTitle: submission?.title || '',
              isFullyApproved: Boolean(seminar.status === 'completed' || seminar.chairperson_signed_at),
              examDate: dateFormatted,
              room: seminar.room || 'Ruang Sidang STITMA',
              chairpersonName: seminar.chairperson_name || seminar.chairperson?.full_name || '',
              chairpersonNip: seminar.chairperson_nip || seminar.chairperson?.nip || '',
              chairpersonApproved: Boolean(seminar.chairperson_signed_at),
              finalScore: seminar.final_score,
              finalGrade: seminar.final_grade,
              resultStatus: statusKelulusanLabel,
              revisionDeadline: deadlineFormatted,
              examinersList: examinerNamesStr,
              docNumber: variables.nomor_surat,
              kaprodiName: docSettings.kaprodi_name || '',
              kaprodiNidn: docSettings.kaprodi_nidn || '',
              kaprodiApproved: Boolean(seminar.status === 'completed' || seminar.chairperson_signed_at),
            }}
            studentInfo={studentInfo}
            variables={variables}
            signaturesData={signaturesData}
            onClose={() => onOpenChange(false)}
          >
            {/* FORMAT BERITA ACARA SEMINAR PROPOSAL SESUAI DOKUMEN RESMI */}
            {isCustomSemproBeritaAcara && (
              (() => {
                const defaultCity = docSettings.default_city || 'Bantul';
                const semproQr = resolveEffectiveQrPlacement(baseTemplate, docSettings);
                const verificationUrl = buildDocumentVerificationUrl({
                  template: baseTemplate,
                  templateCode: targetTemplateCode,
                  docSettings,
                  documentId: seminar.id,
                  documentTitle: baseTemplate?.document_title,
                  verificationData: {
                    id: seminar.id,
                    docType: targetTemplateCode,
                    docTitle: baseTemplate?.document_title,
                    studentName: student?.full_name,
                    studentNim: student?.nim,
                    studentProgram: student?.program || docSettings.program_name,
                    topicTitle: submission?.title || '',
                    isFullyApproved: Boolean(seminar.status === 'completed' || seminar.chairperson_signed_at),
                    examDate: dateFormatted,
                    room: seminar.room || 'Ruang Sidang STITMA',
                    chairpersonName: seminar.chairperson_name || seminar.chairperson?.full_name || '',
                    chairpersonNip: seminar.chairperson_nip || seminar.chairperson?.nip || '',
                    chairpersonApproved: Boolean(seminar.chairperson_signed_at),
                    finalScore: seminar.final_score,
                    finalGrade: seminar.final_grade,
                    resultStatus: statusKelulusanLabel,
                    revisionDeadline: deadlineFormatted,
                    examinersList: examinerNamesStr,
                    docNumber: variables.nomor_surat,
                    kaprodiName: docSettings.kaprodi_name || '',
                    kaprodiNidn: docSettings.kaprodi_nidn || '',
                    kaprodiApproved: Boolean(seminar.status === 'completed' || seminar.chairperson_signed_at),
                  },
                  studentInfo,
                  variables,
                  signaturesData,
                });
                const finalScoreFormatted = seminar.final_score !== null && seminar.final_score !== undefined
                  ? `${seminar.final_score} ( ${seminar.final_grade || determineGradeFromScore(Number(seminar.final_score) || 0, 66).grade} )`
                  : '-';
                const rawTemplateHtml = baseTemplate.body_text_template || '';
                const isTimPengujiBorderless = /<table[^>]*(?:borderless-table|data-borderless="true"|style="[^"]*border:\s*none)[^>]*>[\s\S]*?(?:Jabatan|Tanda Tangan)/i.test(rawTemplateHtml);
                const cellBorderCls = isTimPengujiBorderless ? 'border-0' : 'border border-slate-900';

                return (
                  <div className="my-2 space-y-3 font-serif text-slate-900 text-xs">
                    {/* Paragraf Pembuka */}
                    <p className="text-justify leading-relaxed">
                      Pada hari ini telah dilangsungkan Seminar Proposal Tugas Akhir Program Studi{' '}
                      {student?.program || docSettings.program_name || 'Pendidikan Bahasa Arab'}{' '}
                      {docSettings.institution_line_2 || 'Sekolah Tinggi Ilmu Tarbiyah Madani'} untuk mahasiswa tersebut di bawah ini:
                    </p>

                    {/* Metadata Mahasiswa */}
                    <div className="space-y-1 py-1">
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">Nama</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">{student?.full_name || 'Bagas Irawan'}</span>
                      </div>
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">NIM</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">{student?.nim || '221.372.104'}</span>
                      </div>
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">Judul Tugas Akhir</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal uppercase flex-1 leading-relaxed">
                          {submission?.title || 'EFEKTIVITAS KOMBINASI FLASHCARD DAN TALKING STICK PADA SISWA KELAS V PUTRA MITQ JAMILURRAHMAN'}
                        </span>
                      </div>
                      <div className="flex pt-0.5">
                        <span className="w-36 font-normal shrink-0">Dengan Nilai</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">
                          {seminar.final_score !== null && seminar.final_score !== undefined
                            ? `${seminar.final_score} ( ${seminar.final_grade || determineGradeFromScore(Number(seminar.final_score) || 0, 66).grade} )`
                            : ''}
                        </span>
                      </div>
                    </div>

                    {/* Jadwal Pelaksanaan */}
                    <div className="space-y-1 py-1">
                      <p className="italic">
                        Yang <em>Insya Allah</em> akan dilaksanakan pada:
                      </p>
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">Tanggal</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">{dateFormatted}</span>
                      </div>
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">Pukul</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">{timeStr}</span>
                      </div>
                      <div className="flex">
                        <span className="w-36 font-normal shrink-0">Tempat</span>
                        <span className="w-4 text-center shrink-0">:</span>
                        <span className="font-normal flex-1">{seminar.room || 'Ruang Rapat Ketua STITMA'}</span>
                      </div>
                    </div>

                    {/* Tabel Tim Penguji */}
                    <div className="space-y-2 pt-1">
                      <p className="font-normal">Dengan Tim Penguji Seminar Proposal Sebagai berikut:</p>
                      <table className={`w-full border-collapse text-xs ${isTimPengujiBorderless ? 'border-0 borderless-table' : 'border border-slate-900'}`}>
                        <thead>
                          <tr className="bg-slate-50/50">
                            <th className={`${cellBorderCls} py-1.5 px-2 w-12 text-center font-bold`}>No</th>
                            <th className={`${cellBorderCls} py-1.5 px-3 text-center font-bold`}>Nama</th>
                            <th className={`${cellBorderCls} py-1.5 px-3 w-36 text-center font-bold`}>Jabatan</th>
                            <th className={`${cellBorderCls} py-1.5 px-3 w-48 text-center font-bold`}>Tanda Tangan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {/* 1. Ketua Sidang */}
                          <tr>
                            <td className={`${cellBorderCls} py-2.5 px-2 text-center align-middle font-normal`}>1</td>
                            <td className={`${cellBorderCls} py-2.5 px-3 align-middle font-normal`}>
                              {signaturesData['chairperson']?.name || 'Zulkifli Hayad, M.Pd.'}
                            </td>
                            <td className={`${cellBorderCls} py-2.5 px-3 text-center align-middle font-normal`}>
                              Ketua Sidang
                            </td>
                            <td className={`${cellBorderCls} py-1.5 px-3 text-center align-middle`}>
                              {signaturesData['chairperson']?.signature_url ? (
                                <img
                                  src={signaturesData['chairperson'].signature_url}
                                  alt="TTD Ketua Sidang"
                                  className="h-10 max-w-[140px] mx-auto object-contain"
                                />
                              ) : (
                                <div className="h-8 w-36 border-b border-slate-900 mx-auto" />
                              )}
                            </td>
                          </tr>

                          {/* 2. Penguji (Tepat Baris ke-2) */}
                          {examiners.length > 0 ? (
                            examiners.slice(0, 1).map((ex: any, idx: number) => {
                              const exName = ex.examiner_name || ex.profiles?.full_name || `Dr. Syaiful Anam, M.Pd`;
                              const exRole = ex.role || 'Penguji';
                              return (
                                <tr key={idx}>
                                  <td className={`${cellBorderCls} py-2.5 px-2 text-center align-middle font-normal`}>
                                    2
                                  </td>
                                  <td className={`${cellBorderCls} py-2.5 px-3 align-middle font-normal`}>
                                    {exName}
                                  </td>
                                  <td className={`${cellBorderCls} py-2.5 px-3 text-center align-middle font-normal`}>
                                    {exRole}
                                  </td>
                                  <td className={`${cellBorderCls} py-1.5 px-3 text-center align-middle`}>
                                    {ex.signature_url ? (
                                      <img
                                        src={ex.signature_url}
                                        alt="TTD Penguji"
                                        className="h-10 max-w-[140px] mx-auto object-contain"
                                      />
                                    ) : (
                                      <div className="h-8 w-36 border-b border-slate-900 mx-auto" />
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td className={`${cellBorderCls} py-2.5 px-2 text-center align-middle font-normal`}>2</td>
                              <td className={`${cellBorderCls} py-2.5 px-3 align-middle font-normal`}>
                                Dr. Syaiful Anam, M.Pd
                              </td>
                              <td className={`${cellBorderCls} py-2.5 px-3 text-center align-middle font-normal`}>
                                Penguji
                              </td>
                              <td className={`${cellBorderCls} py-1.5 px-3 text-center align-middle`}>
                                <div className="h-8 w-36 border-b border-slate-900 mx-auto" />
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pengesahan Bawah: Dua Kolom (Kiri: Penguji, Kanan: Dosen Pembimbing) */}
                    <div className="grid grid-cols-2 gap-8 mt-8 pt-4 text-xs font-serif break-inside-avoid page-break-inside-avoid">
                      {/* Kolom Kiri: Penguji */}
                      <div className="text-center flex flex-col items-center justify-between min-h-[140px]">
                        <div>
                          <p className="font-normal text-xs">Penguji,</p>
                        </div>
                        <div className="my-1 h-14 flex items-center justify-center">
                          {pengujiSignature ? (
                            <img
                              src={pengujiSignature}
                              alt="Tanda Tangan Penguji"
                              className="max-h-14 max-w-[140px] object-contain"
                            />
                          ) : (
                            <div className="h-12 w-36" />
                          )}
                        </div>
                        <div>
                          <p className="font-normal text-xs">
                            (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                          </p>
                        </div>
                      </div>

                      {/* Kolom Kanan: Dosen Pembimbing */}
                      <div className="text-center flex flex-col items-center justify-between min-h-[140px]">
                        <div>
                          <p className="text-xs">{defaultCity}, {dateFormatted}</p>
                          <p className="font-normal text-xs mt-0.5">Dosen Pembimbing,</p>
                        </div>
                        <div className="my-1 h-14 flex items-center justify-center">
                          {pembimbingSignature ? (
                            <img
                              src={pembimbingSignature}
                              alt="Tanda Tangan Dosen Pembimbing"
                              className="max-h-14 max-w-[140px] object-contain"
                            />
                          ) : (
                            <div className="h-12 w-36" />
                          )}
                        </div>
                        <div>
                          <p className="font-normal text-xs">
                            ({pembimbingName ? pembimbingName : 'Zulkifli Hayad, M.Pd.'})
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 1 Barcode / QR Code Verifikasi Keabsahan Dokumen Digital */}
                    {semproQr.enabled && semproQr.position === 'signature_side' && verificationUrl && (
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
                );
              })()
            )}

            {/* If Lembar Nilai, render the Rubric Scoring Table */}
            {activeDocType === 'lembar_nilai' && (
              isIndividualExaminerSheet && activeExaminer ? (
                // FORMAT PENILAIAN INDIVIDUAL PENGUJI (Sesuai Format Resmi Dokumen)
                (() => {
                  if (isSempro) {
                    const semproRubricCriteria = [
                      {
                        no: 1,
                        id: 'sempro_crit_1',
                        title: 'PENDAHULUAN',
                        weight: 20,
                        bullets: [
                          'Ketajaman Perumusan Masalah',
                          'Kesesuaian Tujuan Penelitian dengan Masalah Penelitian',
                          'Manfaat Penelitian',
                        ],
                      },
                      {
                        no: 2,
                        id: 'sempro_crit_2',
                        title: 'TINJAUAN PUSTAKA',
                        weight: 20,
                        bullets: [
                          'Relevansi dengan Masalah Penelitian',
                          'Cara Mengutip',
                          'Kemutakhiran Sumber Pustaka',
                          'Cara Penyusunan Daftar Pustaka',
                        ],
                      },
                      {
                        no: 3,
                        id: 'sempro_crit_3',
                        title: 'METODOLOGI PENELITIAN',
                        weight: 30,
                        bullets: [
                          'Kesesuaian Rancangan dengan Masalah Penelitian',
                          'Ketepatan Instrumen Penelitian',
                          'Ketepatan Metode Analisis Data',
                        ],
                      },
                      {
                        no: 4,
                        id: 'sempro_crit_4',
                        title: 'LISAN',
                        weight: 15,
                        bullets: [
                          'Pemahaman Materi dan Kelancaran Presentasi',
                          'Ketepatan dan Pemahaman Jawaban',
                        ],
                      },
                      {
                        no: 5,
                        id: 'sempro_crit_5',
                        title: 'UMUM',
                        weight: 15,
                        bullets: [
                          'Sistematika Proposal',
                          'Keterbacaan',
                          'Penggunaan Bahasa',
                        ],
                      },
                    ];

                    const getScoreVal = (critId: string, idx: number) => {
                      if (!activeExaminer || !Array.isArray(activeExaminer.scores_detail)) return '-';
                      const item = activeExaminer.scores_detail.find(
                        (s: any) => s.criterion_id === critId || s.criterion_id === `sempro_crit_${idx + 1}`
                      );
                      if (item && item.raw_score !== undefined && item.raw_score !== null) {
                        return item.raw_score;
                      }
                      const fallbackItem = activeExaminer.scores_detail[idx];
                      if (fallbackItem && fallbackItem.raw_score !== undefined && fallbackItem.raw_score !== null) {
                        return fallbackItem.raw_score;
                      }
                      return '-';
                    };

                    let finalScoreExaminer = '-';
                    if (activeExaminer.score !== undefined && activeExaminer.score !== null) {
                      finalScoreExaminer = Number(activeExaminer.score).toFixed(1);
                    }
                    const gradeExaminer = determineGradeFromScore(Number(finalScoreExaminer) || 0, 66);
                    const defaultCity = docSettings.default_city || 'Bantul';
                    const verificationUrl = typeof window !== 'undefined'
                      ? `${window.location.origin}/v?doc=lembar_nilai_sempro&id=${seminar.id}`
                      : '';

                    return (
                      <div className="my-2 space-y-3 font-serif text-slate-900">
                        {/* TABEL FORMAT PENILAIAN */}
                        <table className="w-full border-collapse border border-slate-900 text-xs text-slate-900">
                          <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-900 text-slate-900 font-bold text-center">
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
                            {semproRubricCriteria.map((crit, idx) => (
                              <tr key={crit.id} className="hover:bg-slate-50/40">
                                <td className="border border-slate-900 py-2 px-2 text-center align-top font-normal">{crit.no}</td>
                                <td className="border border-slate-900 py-2 px-3 align-top">
                                  <div className="font-bold uppercase text-slate-900">{crit.title}</div>
                                  <ul className="mt-1 space-y-0.5 text-slate-800 list-none pl-0">
                                    {crit.bullets.map((b, bIdx) => (
                                      <li key={bIdx}>- {b}</li>
                                    ))}
                                  </ul>
                                </td>
                                <td className="border border-slate-900 py-2 px-3 text-center align-middle font-normal">
                                  {crit.weight}
                                </td>
                                <td className="border border-slate-900 py-2 px-3 text-center align-middle font-mono font-medium">
                                  {getScoreVal(crit.id, idx)}
                                </td>
                              </tr>
                            ))}

                            {/* Catatan Penguji */}
                            <tr>
                              <td colSpan={4} className="border border-slate-900 py-2 px-3 align-top">
                                <div className="font-normal text-slate-900">Catatan Penguji :</div>
                                <div className="min-h-[45px] mt-1 text-slate-800 whitespace-pre-wrap">
                                  {activeExaminer.revision_notes || '-'}
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {/* Teks Nilai Rata-rata akhir */}
                        <div className="my-2.5 text-xs font-bold text-slate-900">
                          Nilai Rata-rata akhir : (&nbsp;&nbsp;{finalScoreExaminer !== '-' ? `${finalScoreExaminer} ( ${gradeExaminer.grade} )` : '          '}&nbsp;&nbsp;)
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
                                {defaultCity}, {dateFormatted}
                              </p>
                              <p className="font-bold text-xs mt-0.5">
                                {activeExaminer?.role || 'Penguji'}
                              </p>
                            </div>

                            <div className="my-1 h-14 flex items-center justify-center">
                              {activeExaminer?.signature_url ? (
                                <img
                                  src={activeExaminer.signature_url}
                                  alt="Tanda Tangan Penguji"
                                  className="max-h-14 max-w-[140px] object-contain"
                                />
                              ) : (
                                <div className="h-12 w-32 border-b border-dotted border-slate-400" />
                              )}
                            </div>

                            <div>
                              <p className="font-bold text-xs underline decoration-dotted">
                                (&nbsp;{activeExaminer?.examiner_name || activeExaminer?.profiles?.full_name || '.........................................'}&nbsp;)
                              </p>
                              {(activeExaminer?.examiner_nip || activeExaminer?.profiles?.nip) && (
                                <p className="text-[10px] text-slate-600 font-mono mt-0.5">
                                  NIP/NIDN: {activeExaminer.examiner_nip || activeExaminer.profiles?.nip}
                                </p>
                              )}
                            </div>

                            {/* QR Code Verifikasi Dokumen di Pojok Kanan Bawah */}
                            {verificationUrl && (
                              <div className="self-end mt-2 pt-1 border border-slate-300 p-1 rounded bg-white">
                                <QRCodeSVG value={verificationUrl} size={36} />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  const criteriaA = criteria.filter((c: any) => c.category === 'A' || c.order_index <= 7);
                  const criteriaB = criteria.filter((c: any) => c.category === 'B' || c.order_index > 7);

                  const getScoreVal = (critId: string, idx: number) => {
                    if (!activeExaminer || !Array.isArray(activeExaminer.scores_detail)) return '-';
                    const item = activeExaminer.scores_detail.find((s: any) => s.criterion_id === critId);
                    if (item && item.raw_score !== undefined && item.raw_score !== null) {
                      return item.raw_score;
                    }
                    const fallbackItem = activeExaminer.scores_detail[idx];
                    if (fallbackItem && fallbackItem.raw_score !== undefined && fallbackItem.raw_score !== null) {
                      return fallbackItem.raw_score;
                    }
                    return '-';
                  };

                  const scoresA = criteriaA.map((crit: any, idx: number) => {
                    const v = getScoreVal(crit.id, idx);
                    return typeof v === 'number' ? v : null;
                  });
                  const validScoresA = scoresA.filter((s: any): s is number => s !== null);
                  const avgA = validScoresA.length > 0
                    ? (validScoresA.reduce((a: number, b: number) => a + b, 0) / validScoresA.length).toFixed(2)
                    : '-';

                  const scoresB = criteriaB.map((crit: any, idx: number) => {
                    const v = getScoreVal(crit.id, criteriaA.length + idx);
                    return typeof v === 'number' ? v : null;
                  });
                  const validScoresB = scoresB.filter((s: any): s is number => s !== null);
                  const avgB = validScoresB.length > 0
                    ? (validScoresB.reduce((a: number, b: number) => a + b, 0) / validScoresB.length).toFixed(2)
                    : '-';

                  let finalScoreExaminer = '-';
                  if (avgA !== '-' && avgB !== '-') {
                    finalScoreExaminer = ((Number(avgA) + Number(avgB)) / 2).toFixed(2);
                  } else if (activeExaminer.score !== undefined && activeExaminer.score !== null) {
                    finalScoreExaminer = Number(activeExaminer.score).toFixed(2);
                  }

                  const gradeExaminer = determineGradeFromScore(Number(finalScoreExaminer) || 0);
                  const defaultCity = docSettings.default_city || 'Bantul';
                  const verificationUrl = typeof window !== 'undefined'
                    ? `${window.location.origin}/v?doc=lembar_nilai_sidang&id=${seminar.id}`
                    : '';

                  return (
                    <div className="my-2 space-y-3 font-serif">
                      {/* TABEL FORMAT PENILAIAN */}
                      <table className="w-full border-collapse border border-slate-900 text-xs text-slate-900">
                        <thead>
                          <tr className="bg-slate-50/50 border-b border-slate-900 text-slate-900 font-bold text-center">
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
                          <tr className="font-bold bg-slate-50/30">
                            <td className="border border-slate-900 py-1 px-2 text-center font-bold">A</td>
                            <td className="border border-slate-900 py-1 px-3 font-bold uppercase">
                              PENILAIAN DOKUMEN
                            </td>
                            <td className="border border-slate-900 py-1 px-3 text-center font-mono"></td>
                          </tr>
                          {criteriaA.map((crit: any, idx: number) => (
                            <tr key={crit.id} className="hover:bg-slate-50/40">
                              <td className="border border-slate-900 py-1 px-2 text-center">{idx + 1}</td>
                              <td className="border border-slate-900 py-1 px-3">{crit.name}</td>
                              <td className="border border-slate-900 py-1 px-3 text-center font-mono font-medium">
                                {getScoreVal(crit.id, idx)}
                              </td>
                            </tr>
                          ))}
                          {/* Baris Rata-rata A */}
                          <tr className="font-bold bg-slate-50/50">
                            <td colSpan={2} className="border border-slate-900 py-1 px-3 text-center font-bold">
                              Rata-rata
                            </td>
                            <td className="border border-slate-900 py-1 px-3 text-center font-mono font-bold">
                              {avgA}
                            </td>
                          </tr>

                          {/* B. PENILAIAN UJIAN LISAN */}
                          <tr className="font-bold bg-slate-50/30">
                            <td className="border border-slate-900 py-1 px-2 text-center font-bold">B</td>
                            <td className="border border-slate-900 py-1 px-3 font-bold uppercase">
                              PENILAIAN UJIAN LISAN
                            </td>
                            <td className="border border-slate-900 py-1 px-3 text-center font-mono"></td>
                          </tr>
                          {criteriaB.map((crit: any, idx: number) => (
                            <tr key={crit.id} className="hover:bg-slate-50/40">
                              <td className="border border-slate-900 py-1 px-2 text-center">{idx + 1}</td>
                              <td className="border border-slate-900 py-1 px-3">{crit.name}</td>
                              <td className="border border-slate-900 py-1 px-3 text-center font-mono font-medium">
                                {getScoreVal(crit.id, criteriaA.length + idx)}
                              </td>
                            </tr>
                          ))}
                          {/* Baris Rata-rata B */}
                          <tr className="font-bold bg-slate-50/50">
                            <td colSpan={2} className="border border-slate-900 py-1 px-3 text-center font-bold">
                              Rata-rata
                            </td>
                            <td className="border border-slate-900 py-1 px-3 text-center font-mono font-bold">
                              {avgB}
                            </td>
                          </tr>

                          {/* Baris Jumlah Rata-rata A & B */}
                          <tr className="font-bold bg-slate-100/70">
                            <td colSpan={2} className="border border-slate-900 py-1.5 px-3 text-center font-bold">
                              Jumlah Rata-rata A & B
                            </td>
                            <td className="border border-slate-900 py-1.5 px-3 text-center font-mono font-bold text-sm">
                              {finalScoreExaminer}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* Teks Nilai Rata-rata Akhir */}
                      <div className="my-2 text-xs font-bold text-slate-900">
                        Nilai Rata-rata akhir : (&nbsp;&nbsp;{finalScoreExaminer !== '-' ? `${finalScoreExaminer} / ${gradeExaminer.grade}` : '          '}&nbsp;&nbsp;)
                      </div>

                      {/* Bagian Bawah Dua Kolom (Skala Nilai & Pengesahan Penguji) */}
                      <div className="grid grid-cols-2 gap-6 mt-4 pt-2 text-xs text-slate-900 break-inside-avoid page-break-inside-avoid">
                        {/* Kolom Kiri: Tabel Rentang Skala Nilai */}
                        <div className="space-y-1 font-mono text-[11px] leading-tight pt-1">
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">A</span>
                            <span>91 – 100</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">A-</span>
                            <span>81 – 90,99</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">B+</span>
                            <span>71 – 80,99</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">B</span>
                            <span>66 – 70,99</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">C+</span>
                            <span>61 – 65,99</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">D</span>
                            <span>46 – 60,99</span>
                          </div>
                          <div className="flex gap-3">
                            <span className="w-6 font-bold">E</span>
                            <span>0 – 45,99</span>
                          </div>
                        </div>

                        {/* Kolom Kanan: Pengesahan Penguji & Barcode */}
                        <div className="flex flex-col items-center justify-between text-center min-h-[145px]">
                          <div>
                            <p className="text-xs">
                              {defaultCity}, {dateFormatted}
                            </p>
                            <p className="font-bold text-xs mt-0.5">
                              {activeExaminer?.role || 'Penguji'}
                            </p>
                          </div>

                          {/* Tanda Tangan Digital / Spasi */}
                          <div className="my-1 h-14 flex items-center justify-center">
                            {activeExaminer?.signature_url ? (
                              <img
                                src={activeExaminer.signature_url}
                                alt="Tanda Tangan Penguji"
                                className="max-h-14 max-w-[140px] object-contain"
                              />
                            ) : (
                              <div className="h-12 w-32 border-b border-dotted border-slate-400" />
                            )}
                          </div>

                          <div>
                            <p className="font-bold text-xs underline decoration-dotted">
                              (&nbsp;{activeExaminer?.examiner_name || activeExaminer?.profiles?.full_name || '.........................................'}&nbsp;)
                            </p>
                            {(activeExaminer?.examiner_nip || activeExaminer?.profiles?.nip) && (
                              <p className="text-[10px] text-slate-600 font-mono mt-0.5">
                                NIP/NIDN: {activeExaminer.examiner_nip || activeExaminer.profiles?.nip}
                              </p>
                            )}
                          </div>

                          {/* QR Code Verifikasi Dokumen di Pojok Bawah */}
                          {verificationUrl && (
                            <div className="self-end mt-2 pt-1 border border-slate-300 p-1 rounded bg-white">
                              <QRCodeSVG value={verificationUrl} size={54} />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                // FORMAT REKAPITULASI KOMPARATIF SEMUA PENGUJI
                <div className="my-4 space-y-3">
                  <table className="w-full border-collapse border border-slate-700 text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800">
                        <th className="border border-slate-700 py-1.5 px-2 w-10 text-center font-bold">No</th>
                        <th className="border border-slate-700 py-1.5 px-3 text-left font-bold">
                          Komponen & Aspek Penilaian Rubrik
                        </th>
                        <th className="border border-slate-700 py-1.5 px-2 w-20 text-center font-bold">Bobot (%)</th>
                        {examiners.map((ex: any, idx: number) => (
                          <th key={idx} className="border border-slate-700 py-1.5 px-2 w-24 text-center font-bold">
                            {ex.role}
                          </th>
                        ))}
                        <th className="border border-slate-700 py-1.5 px-2 w-24 text-center font-bold">
                          Rata-rata
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {criteria.map((crit: any, idx: number) => {
                        const critScores = examiners.map((ex: any) => {
                          if (Array.isArray(ex.scores_detail)) {
                            const item = ex.scores_detail.find((s: any) => s.criterion_id === crit.id);
                            return item?.raw_score ?? null;
                          }
                          return null;
                        });

                        const validScores = critScores.filter((s): s is number => s !== null);
                        const avg = validScores.length > 0
                          ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 100) / 100
                          : '-';

                        return (
                          <tr key={crit.id} className="hover:bg-slate-50">
                            <td className="border border-slate-700 py-2 px-2 text-center">{idx + 1}</td>
                            <td className="border border-slate-700 py-2 px-3">
                              <span className="font-semibold block">{crit.name}</span>
                              {crit.description && (
                                <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">
                                  {crit.description}
                                </span>
                              )}
                            </td>
                            <td className="border border-slate-700 py-2 px-2 text-center font-semibold">
                              {crit.weight}%
                            </td>
                            {critScores.map((score, sIdx) => (
                              <td key={sIdx} className="border border-slate-700 py-2 px-2 text-center font-mono">
                                {score !== null ? score : '-'}
                              </td>
                            ))}
                            <td className="border border-slate-700 py-2 px-2 text-center font-bold font-mono">
                              {avg}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Total Row */}
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={2} className="border border-slate-700 py-2 px-3 text-right">
                          NILAI AKHIR RATA-RATA:
                        </td>
                        <td className="border border-slate-700 py-2 px-2 text-center">100%</td>
                        {examiners.map((ex: any, idx: number) => (
                          <td key={idx} className="border border-slate-700 py-2 px-2 text-center font-mono text-sm">
                            {ex.score !== undefined && ex.score !== null ? ex.score : '-'}
                          </td>
                        ))}
                        <td className="border border-slate-700 py-2 px-2 text-center font-mono text-sm text-primary">
                          {seminar.final_score !== null && seminar.final_score !== undefined ? seminar.final_score : '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )
            )}
          </UniversalDocumentContainer>
        </div>
      </DialogContent>
    </Dialog>
  );
};
export default SeminarDocumentViewerModal;
