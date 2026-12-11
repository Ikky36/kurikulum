import React, { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SeminarDocumentViewerModal } from '@/components/document/SeminarDocumentViewerModal';
import { useAcademicPeriod } from '@/hooks/useAcademicPeriod';
import { resolveSeminarAcademicYear } from '@/lib/taAssessmentTypes';
import {
  Award,
  Calendar,
  Clock,
  ExternalLink,
  FileCheck,
  FileText,
  MapPin,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';

type DocInitialType = 'berita_acara' | 'lembar_nilai' | 'surat_tugas' | 'jadwal_sidang';

export function RiwayatSidangPengujiTab() {
  const { user, profile } = useAuth();
  const { activeAcademicYear } = useAcademicPeriod();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'sempro' | 'sidang'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'chair' | 'examiner'>('all');
  const [academicYearFilter, setAcademicYearFilter] = useState<string>('all');

  const { data: academicYearsList = [] } = useQuery({
    queryKey: ['academic_years_list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('academic_years')
        .select('id, name, is_active')
        .order('name', { ascending: false });
      if (error) return [];
      return data || [];
    },
  });

  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [selectedSeminarForDoc, setSelectedSeminarForDoc] = useState<any>(null);
  const [docInitialType, setDocInitialType] = useState<DocInitialType>('berita_acara');

  const dosenId = profile?.id || user?.id;
  const normalizedDosenName = profile?.full_name?.trim().toLowerCase() || '';

  const { data: examSeminars = [], isLoading } = useQuery({
    queryKey: ['dosen_riwayat_ketua_penguji', dosenId],
    queryFn: async () => {
      if (!dosenId) return [];
      const { data, error } = await supabase
        .from('ta_seminars')
        .select(`
          *,
          chairperson:chairperson_id(id, full_name, nip, signature_url),
          ta_submissions(
            id, title, document_link, status,
            ta_types(id, name),
            profiles:student_id(id, full_name, nim, program),
            ta_advisors(id, role, profiles:dosen_id(id, full_name, nip, signature_url))
          ),
          ta_examiners(
            id, role, examiner_type, dosen_id, examiner_name, examiner_nip,
            score, scores_detail, revision_notes, signed_at, signature_url, access_token,
            profiles:dosen_id(id, full_name, nip, signature_url)
          )
        `)
        .order('schedule_date', { ascending: false });

      if (error) throw error;

      return (data || []).filter((sem: any) => {
        const isChair =
          sem.chairperson_id === dosenId ||
          (Boolean(normalizedDosenName) &&
            sem.chairperson_name?.trim().toLowerCase() === normalizedDosenName);

        const isExaminer = sem.ta_examiners?.some(
          (ex: any) =>
            ex.dosen_id === dosenId ||
            (Boolean(normalizedDosenName) &&
              (ex.examiner_name?.trim().toLowerCase() === normalizedDosenName ||
                ex.profiles?.full_name?.trim().toLowerCase() === normalizedDosenName))
        );

        return isChair || isExaminer;
      });
    },
    enabled: Boolean(dosenId),
  });

  const enrichedRows = useMemo(() => {
    return examSeminars.map((sem: any) => {
      const isChair =
        sem.chairperson_id === dosenId ||
        (Boolean(normalizedDosenName) &&
          sem.chairperson_name?.trim().toLowerCase() === normalizedDosenName);

      const myExaminers = (sem.ta_examiners || []).filter(
        (ex: any) =>
          ex.dosen_id === dosenId ||
          (Boolean(normalizedDosenName) &&
            (ex.examiner_name?.trim().toLowerCase() === normalizedDosenName ||
              ex.profiles?.full_name?.trim().toLowerCase() === normalizedDosenName))
      );

      const student = sem.ta_submissions?.profiles;
      const isSempro = sem.type === 'sempro';

      return {
        sem,
        isChair,
        myExaminers,
        isExaminer: myExaminers.length > 0,
        isSempro,
        nim: student?.nim || '-',
        nama: student?.full_name || 'Mahasiswa',
        prodi: student?.program || 'Pendidikan Bahasa Arab',
        tahunAkademik: resolveSeminarAcademicYear(sem, activeAcademicYear?.name),
        judul: sem.ta_submissions?.title || '-',
        docLink: sem.ta_submissions?.document_link || '',
      };
    });
  }, [examSeminars, dosenId, normalizedDosenName, activeAcademicYear?.name]);

  const academicYearOptions = useMemo(() => {
    const yearSet = new Set<string>();
    academicYearsList.forEach((ay: any) => {
      if (ay?.name) yearSet.add(ay.name);
    });
    enrichedRows.forEach((row) => {
      if (row.tahunAkademik && row.tahunAkademik !== '-') {
        yearSet.add(row.tahunAkademik);
      }
    });
    return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
  }, [academicYearsList, enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (typeFilter === 'sempro' && !row.isSempro) return false;
      if (typeFilter === 'sidang' && row.isSempro) return false;
      if (roleFilter === 'chair' && !row.isChair) return false;
      if (roleFilter === 'examiner' && !row.isExaminer) return false;
      if (academicYearFilter !== 'all' && row.tahunAkademik !== academicYearFilter) return false;
      if (q) {
        const match =
          row.nim.toLowerCase().includes(q) ||
          row.nama.toLowerCase().includes(q) ||
          row.prodi.toLowerCase().includes(q) ||
          row.tahunAkademik.toLowerCase().includes(q) ||
          row.judul.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [enrichedRows, searchQuery, typeFilter, roleFilter, academicYearFilter]);

  const openSeminarDocument = (sem: any, initialType: DocInitialType = 'berita_acara') => {
    setSelectedSeminarForDoc(sem);
    setDocInitialType(initialType);
    setIsDocModalOpen(true);
  };

  const formatWaktuUjian = (isoDate?: string | null) => {
    if (!isoDate) return { dateText: 'Belum dijadwalkan', timeText: '' };
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return { dateText: isoDate, timeText: '' };
    return {
      dateText: d.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      timeText: `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`,
    };
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <CardTitle className="text-lg sm:text-xl flex items-center gap-2">
                <Award className="w-5 h-5 text-primary" />
                Riwayat Ketua Sidang dan Penguji
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm mt-1">
                Daftar riwayat penugasan Anda sebagai Ketua Sidang maupun Penguji pada Seminar Proposal dan Sidang Munaqosyah Tugas Akhir.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <Input
                  placeholder="Cari NIM, nama, prodi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as 'all' | 'sempro' | 'sidang')}>
                <SelectTrigger className="h-8 w-[150px] text-xs">
                  <SelectValue placeholder="Jenis Ujian" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Semua Ujian</SelectItem>
                  <SelectItem value="sempro" className="text-xs">Seminar Proposal</SelectItem>
                  <SelectItem value="sidang" className="text-xs">Munaqosyah TA</SelectItem>
                </SelectContent>
              </Select>

              <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as 'all' | 'chair' | 'examiner')}>
                <SelectTrigger className="h-8 w-[145px] text-xs">
                  <SelectValue placeholder="Peran" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Semua Peran</SelectItem>
                  <SelectItem value="chair" className="text-xs">Ketua Sidang</SelectItem>
                  <SelectItem value="examiner" className="text-xs">Penguji</SelectItem>
                </SelectContent>
              </Select>

              <Select value={academicYearFilter} onValueChange={setAcademicYearFilter}>
                <SelectTrigger className="h-8 w-[165px] text-xs">
                  <SelectValue placeholder="Tahun Akademik" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Semua Tahun Akademik</SelectItem>
                  {academicYearOptions.map((ay) => (
                    <SelectItem key={ay} value={ay} className="text-xs">
                      {ay}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
          {/* Desktop Table View */}
          <div className="rounded-md border hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">No</TableHead>
                  <TableHead>NIM Mahasiswa</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Prodi</TableHead>
                  <TableHead>Tahun Akademik</TableHead>
                  <TableHead>Waktu Ujian</TableHead>
                  <TableHead className="text-right">Dokumentasi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      Memuat riwayat ketua sidang dan penguji...
                    </TableCell>
                  </TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      Belum ada riwayat penugasan ketua sidang atau penguji Seminar Proposal / Munaqosyah TA.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row, idx) => {
                    const { sem, isChair, myExaminers, isSempro, nim, nama, prodi, tahunAkademik, judul, docLink } = row;
                    const { dateText, timeText } = formatWaktuUjian(sem.schedule_date);
                    const normalizedDocUrl = docLink
                      ? (docLink.startsWith('http') ? docLink : `https://${docLink}`)
                      : '';

                    return (
                      <TableRow key={sem.id}>
                        <TableCell className="text-center font-mono text-xs text-muted-foreground">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono text-xs sm:text-sm whitespace-nowrap">
                          {nim}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{nama}</div>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              {isSempro ? 'Seminar Proposal' : 'Sidang Munaqosyah'}
                            </Badge>
                            {isChair && (
                              <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] px-1.5 py-0">
                                Ketua Sidang
                              </Badge>
                            )}
                            {myExaminers.map((ex: any) => (
                              <Badge key={ex.id} variant="outline" className="text-[10px] px-1.5 py-0">
                                {ex.role || 'Penguji'}
                              </Badge>
                            ))}
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-1 mt-1 max-w-[260px]" title={judul}>
                            {judul}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs sm:text-sm">{prodi}</TableCell>
                        <TableCell className="text-xs sm:text-sm whitespace-nowrap">
                          <Badge variant="outline" className="font-mono text-xs">
                            {tahunAkademik}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5 text-xs">
                            <div className="font-medium flex items-center gap-1 whitespace-nowrap">
                              <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                              {dateText}
                            </div>
                            {timeText && (
                              <div className="text-muted-foreground flex items-center gap-1 whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                {timeText}
                              </div>
                            )}
                            {sem.room && (
                              <div className="text-primary/90 font-medium flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate max-w-[160px]" title={sem.room}>{sem.room}</span>
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 px-2"
                              onClick={() => openSeminarDocument(sem, 'berita_acara')}
                              title="Cetak / Lihat Berita Acara"
                            >
                              <FileText className="w-3.5 h-3.5 text-primary" />
                              Berita Acara
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 px-2"
                              onClick={() => openSeminarDocument(sem, 'lembar_nilai')}
                              title="Cetak / Lihat Lembar Nilai Rubrik"
                            >
                              <Award className="w-3.5 h-3.5 text-amber-600" />
                              Nilai
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 px-2"
                              onClick={() => openSeminarDocument(sem, 'surat_tugas')}
                              title="Cetak / Lihat Surat Tugas"
                            >
                              <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                              Surat Tugas
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 px-2"
                              onClick={() => openSeminarDocument(sem, 'jadwal_sidang')}
                              title={isSempro ? 'Cetak / Lihat Jadwal Sempro' : 'Cetak / Lihat Jadwal Sidang'}
                            >
                              <Printer className="w-3.5 h-3.5 text-purple-600" />
                              Jadwal
                            </Button>
                            {normalizedDocUrl && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1 px-2 text-primary"
                                asChild
                              >
                                <a href={normalizedDocUrl} target="_blank" rel="noopener noreferrer" title="Buka Tautan Naskah Mahasiswa">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Naskah
                                </a>
                              </Button>
                            )}
                            {myExaminers[0]?.access_token && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1 px-2"
                                onClick={() => window.open('/evaluasi-ta/penguji?token=' + myExaminers[0].access_token, '_blank')}
                                title="Buka Halaman Evaluasi Penguji"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Evaluasi
                              </Button>
                            )}
                            {isChair && sem.chairperson_access_token && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1 px-2"
                                onClick={() => window.open('/evaluasi-ta/ketua-sidang?token=' + sem.chairperson_access_token, '_blank')}
                                title="Buka Halaman Ketua Sidang"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                                Sidang
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {isLoading ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                Memuat riwayat ketua sidang dan penguji...
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground border rounded-lg">
                Belum ada riwayat penugasan ketua sidang atau penguji.
              </div>
            ) : (
              filteredRows.map((row) => {
                const { sem, isChair, myExaminers, isSempro, nim, nama, prodi, tahunAkademik, judul, docLink } = row;
                const { dateText, timeText } = formatWaktuUjian(sem.schedule_date);
                const normalizedDocUrl = docLink
                  ? (docLink.startsWith('http') ? docLink : `https://${docLink}`)
                  : '';

                return (
                  <div key={sem.id} className="p-3.5 rounded-lg border bg-card shadow-xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm">{nama}</div>
                        <div className="text-xs font-mono text-muted-foreground">NIM: {nim}</div>
                        <div className="text-xs text-muted-foreground">{prodi} • TA {tahunAkademik}</div>
                      </div>
                      <Badge variant="secondary" className="text-[10px] shrink-0">
                        {isSempro ? 'Sempro' : 'Munaqosyah'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {isChair && (
                        <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px]">
                          Ketua Sidang
                        </Badge>
                      )}
                      {myExaminers.map((ex: any) => (
                        <Badge key={ex.id} variant="outline" className="text-[10px]">
                          {ex.role || 'Penguji'}
                        </Badge>
                      ))}
                    </div>

                    <p className="text-xs text-foreground/90 line-clamp-2">{judul}</p>

                    <div className="text-xs bg-muted/30 p-2 rounded border space-y-0.5">
                      <div className="flex items-center gap-1 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        {dateText} {timeText ? `• ${timeText}` : ''}
                      </div>
                      {sem.room && (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <MapPin className="w-3.5 h-3.5" />
                          {sem.room}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => openSeminarDocument(sem, 'berita_acara')}>
                        <FileText className="w-3 h-3 mr-1" /> Berita Acara
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => openSeminarDocument(sem, 'lembar_nilai')}>
                        <Award className="w-3 h-3 mr-1" /> Nilai
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => openSeminarDocument(sem, 'surat_tugas')}>
                        <FileCheck className="w-3 h-3 mr-1" /> Surat Tugas
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => openSeminarDocument(sem, 'jadwal_sidang')}>
                        <Printer className="w-3 h-3 mr-1" /> Jadwal
                      </Button>
                      {normalizedDocUrl && (
                        <Button size="sm" variant="ghost" className="h-7 text-xs" asChild>
                          <a href={normalizedDocUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="w-3 h-3 mr-1" /> Naskah
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {selectedSeminarForDoc && (
        <SeminarDocumentViewerModal
          open={isDocModalOpen}
          onOpenChange={setIsDocModalOpen}
          seminar={selectedSeminarForDoc}
          initialDocType={docInitialType}
        />
      )}
    </div>
  );
}
