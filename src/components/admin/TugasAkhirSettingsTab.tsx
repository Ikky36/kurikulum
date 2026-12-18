import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Trash2, Plus, Edit, ArrowUp, ArrowDown, Lock, Unlock } from 'lucide-react';
import {
  TA_SUBADMIN_LOCK_DAYS,
  getSubAdminLockDays,
  getSeminarCompletedTimestamp,
  getSeminarLockStateForSubAdmin,
  parseSubAdminUnlockedSeminars,
} from '@/lib/taAssessmentTypes';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TaRubricManagerCard } from '@/components/admin/TaRubricManagerCard';
import { FullWindowPicker } from '@/components/ui/full-window-picker';

export const TugasAkhirSettingsTab = () => {
  const queryClient = useQueryClient();
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeDesc, setNewTypeDesc] = useState('');
  const [isTypeDialogOpen, setIsTypeDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<any>(null);

  const [activeTab, setActiveTab] = useState('umum');
  const [isReqDialogOpen, setIsReqDialogOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<any>(null);
  
  // Requirement Form State
  const [reqName, setReqName] = useState('');
  const [reqPhase, setReqPhase] = useState('umum');
  const [reqIsGeneral, setReqIsGeneral] = useState(true);
  const [reqTypeId, setReqTypeId] = useState('all');
  const [reqType, setReqType] = useState('document');
  const [reqValueSks, setReqValueSks] = useState(140);
  const [reqValueSemester, setReqValueSemester] = useState(7);
  const [reqValuePredicateId, setReqValuePredicateId] = useState('');
  const [reqValuePredicateLimit, setReqValuePredicateLimit] = useState(2);
  const [reqValueCourseId, setReqValueCourseId] = useState('');
  const [reqValueAutoFill, setReqValueAutoFill] = useState('student_name');
  const [reqIsRequired, setReqIsRequired] = useState(true);

  const resetReqForm = () => {
    setEditingReq(null);
    setReqName('');
    setReqPhase('umum');
    setReqIsGeneral(true);
    setReqTypeId('all');
    setReqType('document');
    setReqValueSks(140);
    setReqValueSemester(7);
    setReqValuePredicateId('');
    setReqValuePredicateLimit(2);
    setReqValueCourseId('');
    setReqValueAutoFill('student_name');
    setReqIsRequired(true);
  };

  const openEditReq = (req: any) => {
    setEditingReq(req);
    setReqName(req.name);
    setReqPhase(req.phase);
    setReqIsGeneral(req.is_general);
    setReqTypeId(req.type_id || 'all');
    setReqType(req.req_type);
    
    if (req.req_type === 'min_sks') setReqValueSks(req.req_value?.min || 140);
    if (req.req_type === 'min_semester') setReqValueSemester(req.req_value?.min || 7);
    if (req.req_type === 'predicate') {
      setReqValuePredicateId(req.req_value?.predicate_id || '');
      setReqValuePredicateLimit(req.req_value?.max_count || 2);
    }
    if (req.req_type === 'course') setReqValueCourseId(req.req_value?.course_ids?.[0] || '');
    if (req.req_type === 'auto_fill') setReqValueAutoFill(req.req_value?.field || 'student_name');
    
    setReqIsRequired(req.is_required);
    setIsReqDialogOpen(true);
  };

  const openAddReq = () => {
    resetReqForm();
    setReqPhase(activeTab);
    setIsReqDialogOpen(true);
  };

  const openAddType = () => {
    setEditingType(null);
    setNewTypeName('');
    setNewTypeDesc('');
    setIsTypeDialogOpen(true);
  };

  const openEditType = (type: any) => {
    setEditingType(type);
    setNewTypeName(type.name);
    setNewTypeDesc(type.description || '');
    setIsTypeDialogOpen(true);
  };

  const { data: taTypes, isLoading: typesLoading } = useQuery({
    queryKey: ['ta_types'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ta_types').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    }
  });

  const { data: taRequirements, isLoading: reqsLoading } = useQuery({
    queryKey: ['ta_requirements'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ta_requirements').select('*, ta_types(name)').order('order_num', { ascending: true }).order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    }
  });

  const { data: instrumenPenilaian } = useQuery({
    queryKey: ['instrumen_penilaian'],
    queryFn: async () => {
      const { data, error } = await supabase.from('instrumen_penilaian').select('*').order('rentang_max', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  const { data: courses } = useQuery({
    queryKey: ['courses'],
    queryFn: async () => {
      const { data, error } = await supabase.from('courses').select('id, name, code').order('name');
      if (error) throw error;
      return data;
    }
  });

  const saveTypeMutation = useMutation({
    mutationFn: async () => {
      if (editingType) {
        const { error } = await supabase.from('ta_types').update({
          name: newTypeName,
          description: newTypeDesc
        }).eq('id', editingType.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('ta_types').insert({
          name: newTypeName,
          description: newTypeDesc
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_types'] });
      toast.success(`Jenis Tugas Akhir berhasil ${editingType ? 'diperbarui' : 'ditambahkan'}`);
      setIsTypeDialogOpen(false);
    },
    onError: (error) => toast.error('Gagal menyimpan: ' + error.message)
  });

  const deleteTypeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ta_types').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_types'] });
      queryClient.invalidateQueries({ queryKey: ['ta_requirements'] });
      toast.success('Jenis Tugas Akhir berhasil dihapus');
    },
    onError: (error) => toast.error('Gagal menghapus: ' + error.message)
  });

  const saveReqMutation = useMutation({
    mutationFn: async () => {
      let req_value = {};
      if (reqType === 'min_sks') req_value = { min: reqValueSks };
      else if (reqType === 'min_semester') req_value = { min: reqValueSemester };
      else if (reqType === 'predicate') req_value = { predicate_id: reqValuePredicateId, max_count: reqValuePredicateLimit };
      else if (reqType === 'course') req_value = { course_ids: [reqValueCourseId] };
      else if (reqType === 'auto_fill') req_value = { field: reqValueAutoFill };

      const payload = {
        name: reqName,
        phase: reqPhase,
        is_general: reqPhase === 'umum' ? true : reqIsGeneral,
        type_id: (reqPhase !== 'umum' && !reqIsGeneral && reqTypeId !== 'all') ? reqTypeId : null,
        req_type: reqType,
        req_value: req_value,
        is_required: reqIsRequired
      };

      if (editingReq) {
        const { error } = await supabase.from('ta_requirements').update(payload).eq('id', editingReq.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('ta_requirements').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_requirements'] });
      toast.success(`Persyaratan berhasil ${editingReq ? 'diperbarui' : 'ditambahkan'}`);
      setIsReqDialogOpen(false);
    },
    onError: (error) => toast.error('Gagal menyimpan: ' + error.message)
  });

  const deleteReqMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ta_requirements').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_requirements'] });
      toast.success('Persyaratan berhasil dihapus');
    },
    onError: (error) => toast.error('Gagal menghapus: ' + error.message)
  });

  const updateReqInlineMutation = useMutation({
    mutationFn: async ({ id, field, value }: { id: string, field: string, value: any }) => {
      const { error } = await supabase.from('ta_requirements').update({ [field]: value }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_requirements'] });
      toast.success('Status Wajib diperbarui');
    }
  });

  const moveRequirementMutation = useMutation({
    mutationFn: async ({ list, index, direction }: { list: any[], index: number, direction: 'up' | 'down' }) => {
      const newList = [...list];
      const swapIndex = direction === 'up' ? index - 1 : index + 1;
      [newList[index], newList[swapIndex]] = [newList[swapIndex], newList[index]];

      for (let i = 0; i < newList.length; i++) {
        const { error } = await supabase.from('ta_requirements').update({ order_num: i }).eq('id', newList[i].id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ta_requirements'] });
    },
    onError: (error) => toast.error('Gagal mengurutkan: ' + error.message)
  });

  const { data: appSettings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('*');
      if (error) throw error;
      const settingsMap: Record<string, string> = {};
      data?.forEach((s: any) => {
        settingsMap[s.setting_key] = s.setting_value || '';
      });
      return settingsMap;
    }
  });

  const allowStudentDelete = appSettings?.ta_allow_student_delete_submission === 'true';
  const allowSubAdminEditCompleted = appSettings?.ta_allow_subadmin_edit_completed_after_4days === 'true';
  const subAdminLockDays = getSubAdminLockDays(appSettings);
  const [lockDaysDraft, setLockDaysDraft] = useState<string>('');
  const unlockedSeminarIds = parseSubAdminUnlockedSeminars(appSettings?.ta_subadmin_unlocked_seminars);
  const forceLockedSeminarIds = parseSubAdminUnlockedSeminars(appSettings?.ta_subadmin_force_locked_seminars);

  const effectiveLockDaysInput = lockDaysDraft !== '' ? lockDaysDraft : String(subAdminLockDays);

  const { data: completedSeminarsForPolicy = [] } = useQuery({
    queryKey: ['ta_completed_past_grace_seminars'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ta_seminars')
        .select(`
          id, type, status, schedule_date, chairperson_signed_at, locked_at, updated_at, created_at,
          ta_submissions(id, title, profiles:student_id(full_name, nim))
        `)
        .in('status', ['completed', 'finished'])
        .order('updated_at', { ascending: false });
      if (error) return [];
      return data || [];
    },
  });

  const updateSettingMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: string }) => {
      const { error } = await supabase
        .from('app_settings')
        .upsert({ setting_key: key, setting_value: value }, { onConflict: 'setting_key' });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
      queryClient.invalidateQueries({ queryKey: ['app-settings-all'] });
      toast.success('Pengaturan berhasil diperbarui');
    },
    onError: (err: any) => {
      toast.error('Gagal memperbarui pengaturan: ' + err.message);
    }
  });

  const updateMultipleSettingsMutation = useMutation({
    mutationFn: async (entries: Array<{ key: string; value: string }>) => {
      for (const entry of entries) {
        const { error } = await supabase
          .from('app_settings')
          .upsert({ setting_key: entry.key, setting_value: entry.value }, { onConflict: 'setting_key' });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
      queryClient.invalidateQueries({ queryKey: ['app-settings-all'] });
      toast.success('Izin ujian Sub-Admin berhasil diperbarui');
    },
    onError: (err: any) => {
      toast.error('Gagal memperbarui izin: ' + err.message);
    }
  });

  const toggleSubAdminSeminarAccess = (seminarId: string, allowEdit: boolean) => {
    const nextUnlocked = allowEdit
      ? Array.from(new Set([...unlockedSeminarIds, seminarId]))
      : unlockedSeminarIds.filter((id) => id !== seminarId);
    const nextForceLocked = allowEdit
      ? forceLockedSeminarIds.filter((id) => id !== seminarId)
      : Array.from(new Set([...forceLockedSeminarIds, seminarId]));

    updateMultipleSettingsMutation.mutate([
      { key: 'ta_subadmin_unlocked_seminars', value: JSON.stringify(nextUnlocked) },
      { key: 'ta_subadmin_force_locked_seminars', value: JSON.stringify(nextForceLocked) },
    ]);
  };

  const handleSaveLockDays = (daysValue: number) => {
    const normalized = Math.max(0, Math.min(365, Math.floor(daysValue)));
    setLockDaysDraft(String(normalized));
    updateSettingMutation.mutate({
      key: 'ta_subadmin_lock_days',
      value: String(normalized),
    });
  };

  const renderReqRow = (req: any, index: number, arr: any[], isInheritedUmum = false) => (
    <TableRow key={req.id} className={isInheritedUmum ? 'bg-blue-50/20 dark:bg-blue-950/10' : undefined}>
      <TableCell className="font-medium">
        <div className="flex items-center gap-2">
          <span>{req.name}</span>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          {isInheritedUmum && (
            <Badge variant="outline" className="border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 text-[11px] font-semibold">
              Syarat Umum
            </Badge>
          )}
          <Badge variant={req.is_general ? 'default' : 'outline'} className="text-[11px]">
            {req.is_general ? 'Semua Jenis' : `Khusus: ${req.ta_types?.name}`}
          </Badge>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="secondary" className="capitalize text-[11px]">
          {req.req_type === 'document' ? 'Input URL/Link' : 
           req.req_type === 'auto_fill' ? 'Auto-Fill Data' :
           req.req_type === 'min_sks' ? 'Syarat SKS' : 
           req.req_type === 'min_semester' ? 'Syarat Semester' :
           req.req_type === 'predicate' ? 'Syarat Nilai (Predikat)' :
           req.req_type === 'course' ? 'Lulus Matkul' : req.req_type}
        </Badge>
      </TableCell>
      <TableCell className="text-sm">
        {req.req_type === 'min_sks' && `Min ${req.req_value?.min} SKS`}
        {req.req_type === 'min_semester' && `Min Sem ${req.req_value?.min}`}
        {req.req_type === 'predicate' && `Max ${req.req_value?.max_count} MK (${instrumenPenilaian?.find((i:any) => i.id === req.req_value?.predicate_id)?.predikat})`}
        {req.req_type === 'course' && `Matkul ID: ${req.req_value?.course_ids?.[0]}`}
        {req.req_type === 'document' && '-'}
        {req.req_type === 'auto_fill' && (
          req.req_value?.field === 'doc_pengesahan_sempro'
            ? 'Dokumen: Pengesahan Sempro'
            : req.req_value?.field === 'doc_pengesahan_ta'
            ? 'Dokumen: Pengesahan TA'
            : req.req_value?.field === 'doc_kartu_bimbingan'
            ? 'Dokumen: Kartu Bimbingan'
            : `Field: ${req.req_value?.field}`
        )}
      </TableCell>
      <TableCell>
        <Switch 
          checked={req.is_required} 
          onCheckedChange={(checked) => updateReqInlineMutation.mutate({ id: req.id, field: 'is_required', value: checked })}
        />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} onClick={() => moveRequirementMutation.mutate({ list: arr, index, direction: 'up' })}>
            <ArrowUp className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === arr.length - 1} onClick={() => moveRequirementMutation.mutate({ list: arr, index, direction: 'down' })}>
            <ArrowDown className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 ml-1 mr-1" onClick={() => openEditReq(req)}>
            <Edit className="w-4 h-4" />
          </Button>
          <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => {
            if (confirm('Hapus persyaratan ini?')) deleteReqMutation.mutate(req.id);
          }}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );

  if (typesLoading || reqsLoading) return <div>Memuat pengaturan...</div>;

  return (
    <div className="space-y-6">
      {/* Kebijakan Pengajuan Judul */}
      <Card>
        <CardHeader>
          <CardTitle>Kebijakan Pengajuan Judul</CardTitle>
          <CardDescription>
            Atur izin dan kebijakan bagi mahasiswa dalam mengelola riwayat pengajuan judul tugas akhir.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-card">
            <div className="space-y-1">
              <Label className="text-base font-medium">Izinkan Mahasiswa Menghapus Judul</Label>
              <p className="text-sm text-muted-foreground">
                Jika diaktifkan, tombol Hapus akan tersedia bagi mahasiswa untuk semua judul (termasuk judul yang sudah Disetujui) guna merapikan pengajuan alternatif yang tidak terpilih. Jika dimatikan, judul yang sudah Disetujui akan terkunci dari penghapusan.
              </p>
            </div>
            <Switch
              checked={allowStudentDelete}
              onCheckedChange={(checked) => {
                updateSettingMutation.mutate({
                  key: 'ta_allow_student_delete_submission',
                  value: checked ? 'true' : 'false'
                });
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Kebijakan Kunci Sub-Admin pada Ujian Selesai */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-primary" />
            Izin Sub-Admin pada Ujian Selesai (Kunci Otomatis {subAdminLockDays} Hari)
          </CardTitle>
          <CardDescription>
            Batasi agar jadwal Sempro maupun Munaqosyah yang telah selesai tidak dapat diubah atau dihapus oleh Sub-Admin setelah melewati batas hari yang ditentukan (default {TA_SUBADMIN_LOCK_DAYS} hari, atau 0 hari untuk langsung terkunci saat selesai).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-card">
            <div className="space-y-1">
              <Label className="text-base font-medium">
                Izinkan Sub-Admin Mengubah/Menghapus Semua Ujian Selesai
              </Label>
              <p className="text-sm text-muted-foreground">
                Jika dimatikan (default), ujian yang berstatus Selesai otomatis terkunci bagi Sub-Admin setelah {subAdminLockDays} hari (kecuali diizinkan per ujian di bawah).
              </p>
            </div>
            <Switch
              checked={allowSubAdminEditCompleted}
              onCheckedChange={(checked) => {
                updateSettingMutation.mutate({
                  key: 'ta_allow_subadmin_edit_completed_after_4days',
                  value: checked ? 'true' : 'false',
                });
              }}
            />
          </div>

          {!allowSubAdminEditCompleted && (
            <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 border rounded-lg bg-muted/20">
                <div className="space-y-1">
                  <Label className="text-sm font-semibold">Batas Waktu Edit Sub-Admin Setelah Ujian Selesai (Hari)</Label>
                  <p className="text-xs text-muted-foreground">
                    Isi <strong>0</strong> jika ingin ujian yang berstatus <strong>Selesai</strong> langsung terkunci seketika bagi Sub-Admin, atau isi <strong>{TA_SUBADMIN_LOCK_DAYS}</strong> untuk masa tenggang {TA_SUBADMIN_LOCK_DAYS} hari.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Input
                    type="number"
                    min={0}
                    max={365}
                    value={effectiveLockDaysInput}
                    onChange={(e) => setLockDaysDraft(e.target.value)}
                    className="w-20 h-8 text-xs text-center"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs"
                    disabled={updateSettingMutation.isPending}
                    onClick={() => handleSaveLockDays(Number(effectiveLockDaysInput || 0))}
                  >
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={subAdminLockDays === 0 ? 'secondary' : 'outline'}
                    className="h-8 text-xs"
                    disabled={updateSettingMutation.isPending}
                    onClick={() => handleSaveLockDays(0)}
                  >
                    Langsung Kunci (0 Hari)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={subAdminLockDays === TA_SUBADMIN_LOCK_DAYS ? 'secondary' : 'outline'}
                    className="h-8 text-xs"
                    disabled={updateSettingMutation.isPending}
                    onClick={() => handleSaveLockDays(TA_SUBADMIN_LOCK_DAYS)}
                  >
                    Default ({TA_SUBADMIN_LOCK_DAYS} Hari)
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">
                    Kontrol Izin Per Ujian Selesai
                  </Label>
                  <Badge variant="outline" className="text-xs">
                    {completedSeminarsForPolicy.length} Ujian Selesai
                  </Badge>
                </div>
                {completedSeminarsForPolicy.length === 0 ? (
                  <div className="text-xs text-muted-foreground p-3 border rounded-md bg-muted/20">
                    Belum ada ujian yang berstatus Selesai.
                  </div>
                ) : (
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Mahasiswa</TableHead>
                          <TableHead>Jenis Ujian</TableHead>
                          <TableHead>Selesai Sejak</TableHead>
                          <TableHead>Status Akses Sub-Admin</TableHead>
                          <TableHead className="text-right">Izinkan Sub-Admin</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {completedSeminarsForPolicy.map((sem: any) => {
                          const completedTs = getSeminarCompletedTimestamp(sem);
                          const daysAgo = completedTs
                            ? Math.max(0, Math.floor((Date.now() - completedTs) / (24 * 60 * 60 * 1000)))
                            : 0;
                          const lockState = getSeminarLockStateForSubAdmin(sem, 'sub_admin', appSettings);
                          const isAllowedForSubAdmin = !lockState.isLocked;
                          return (
                            <TableRow key={sem.id}>
                              <TableCell>
                                <div className="font-medium text-xs sm:text-sm">
                                  {sem.ta_submissions?.profiles?.full_name || 'Mahasiswa'}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {sem.ta_submissions?.profiles?.nim || '-'}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary" className="text-[11px]">
                                  {sem.type === 'sempro' ? 'Sempro' : 'Munaqosyah'}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {completedTs
                                  ? `${new Date(completedTs).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} (${daysAgo} hari lalu)`
                                  : '-'}
                              </TableCell>
                              <TableCell>
                                {lockState.isLocked ? (
                                  <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 text-[11px] gap-1">
                                    <Lock className="w-3 h-3" />
                                    {lockState.reason === 'force_locked' ? 'Dikunci Admin' : `Terkunci (>= ${lockState.lockDays} Hari)`}
                                  </Badge>
                                ) : lockState.reason === 'within_grace' ? (
                                  <Badge variant="outline" className="text-blue-700 border-blue-300 bg-blue-50 text-[11px] gap-1">
                                    Masa Tenggang (sisa {lockState.remainingDays} hari)
                                  </Badge>
                                ) : (
                                  <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-300 text-[11px] gap-1">
                                    <Unlock className="w-3 h-3" /> Diizinkan Admin
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <Switch
                                  checked={isAllowedForSubAdmin}
                                  onCheckedChange={(checked) => toggleSubAdminSeminarAccess(sem.id, checked)}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Jenis Tugas Akhir</CardTitle>
            <CardDescription>Kelola jenis tugas akhir seperti Skripsi, Tesis, Jurnal, atau Portofolio.</CardDescription>
          </div>
          <Dialog open={isTypeDialogOpen} onOpenChange={setIsTypeDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" onClick={openAddType}><Plus className="w-4 h-4 mr-2"/> Tambah Jenis TA</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingType ? 'Edit Jenis Tugas Akhir' : 'Tambah Jenis Tugas Akhir'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Nama Jenis (Contoh: Skripsi)</Label>
                  <Input value={newTypeName} onChange={(e) => setNewTypeName(e.target.value)} placeholder="Masukkan nama..." />
                </div>
                <div className="space-y-2">
                  <Label>Keterangan (Opsional)</Label>
                  <Input value={newTypeDesc} onChange={(e) => setNewTypeDesc(e.target.value)} placeholder="Deskripsi singkat..." />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsTypeDialogOpen(false)}>Batal</Button>
                <Button onClick={() => saveTypeMutation.mutate()} disabled={!newTypeName || saveTypeMutation.isPending}>Simpan</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis Tugas Akhir</TableHead>
                  <TableHead>Keterangan</TableHead>
                  <TableHead className="w-32">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taTypes?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground py-6">Belum ada jenis Tugas Akhir.</TableCell>
                  </TableRow>
                )}
                {taTypes?.map((type: any) => (
                  <TableRow key={type.id}>
                    <TableCell className="font-medium">{type.name}</TableCell>
                    <TableCell>{type.description || '-'}</TableCell>
                    <TableCell>
                      <Button variant="outline" size="icon" className="mr-2" onClick={() => openEditType(type)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => {
                        if (confirm('Yakin ingin menghapus jenis TA ini?')) deleteTypeMutation.mutate(type.id);
                      }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Persyaratan Tugas Akhir</CardTitle>
            <CardDescription>Manajemen persyaratan dinamis untuk mahasiswa.</CardDescription>
          </div>
          <Dialog open={isReqDialogOpen} onOpenChange={setIsReqDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" onClick={openAddReq}><Plus className="w-4 h-4 mr-2"/> Tambah Syarat</Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100vw-1rem)] sm:w-[96vw] md:w-[94vw] max-w-5xl max-h-[92dvh] flex flex-col p-4 sm:p-6 overflow-hidden">
              <DialogHeader className="flex-shrink-0">
                <DialogTitle>{editingReq ? 'Edit Syarat' : 'Tambah Syarat Baru'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4 flex-1 min-h-0 overflow-y-auto pr-1 sm:pr-2">
                <div className="space-y-2">
                  <Label>Nama Persyaratan</Label>
                  <Input value={reqName} onChange={(e) => setReqName(e.target.value)} placeholder="Contoh: Lulus TOEFL 500" />
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Fase Validasi</Label>
                    <Select value={reqPhase} onValueChange={(val) => { setReqPhase(val); if(val === 'umum') setReqIsGeneral(true); }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="umum">Persyaratan Umum Awal</SelectItem>
                        <SelectItem value="pengajuan_judul">Pengajuan Judul</SelectItem>
                        <SelectItem value="sempro">Seminar Proposal</SelectItem>
                        <SelectItem value="sidang">Sidang Akhir</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {reqPhase !== 'umum' && (
                    <div className="space-y-2">
                      <Label>Cakupan Jenis TA</Label>
                      <Select 
                        value={reqIsGeneral ? 'all' : reqTypeId} 
                        onValueChange={(val) => {
                          if (val === 'all') setReqIsGeneral(true);
                          else { setReqIsGeneral(false); setReqTypeId(val); }
                        }}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Semua Jenis TA</SelectItem>
                          {taTypes?.map(t => <SelectItem key={t.id} value={t.id}>Khusus: {t.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Jenis Validasi</Label>
                  <Select value={reqType} onValueChange={setReqType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="document">Input URL/Link (Mahasiswa)</SelectItem>
                      <SelectItem value="auto_fill">Data Otomatis (Read-Only)</SelectItem>
                      <SelectItem value="min_sks">Batas Minimal SKS (Otomatis)</SelectItem>
                      <SelectItem value="min_semester">Batas Minimal Semester (Otomatis)</SelectItem>
                      <SelectItem value="predicate">Batas Maksimal Predikat (Otomatis)</SelectItem>
                      <SelectItem value="course">Lulus Mata Kuliah (Otomatis)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {reqType === 'min_sks' && (
                  <div className="space-y-2">
                    <Label>Minimal Jumlah SKS Lulus</Label>
                    <Input type="number" min={1} value={reqValueSks} onChange={(e) => setReqValueSks(parseInt(e.target.value))} />
                  </div>
                )}

                {reqType === 'min_semester' && (
                  <div className="space-y-2">
                    <Label>Minimal Semester</Label>
                    <Input type="number" min={1} max={14} value={reqValueSemester} onChange={(e) => setReqValueSemester(parseInt(e.target.value))} />
                  </div>
                )}

                {reqType === 'predicate' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Predikat</Label>
                      <Select value={reqValuePredicateId} onValueChange={setReqValuePredicateId}>
                        <SelectTrigger><SelectValue placeholder="Pilih..." /></SelectTrigger>
                        <SelectContent>
                          {instrumenPenilaian?.map(i => <SelectItem key={i.id} value={i.id}>{i.predikat}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Maksimal Jumlah MK</Label>
                      <Input type="number" min={0} value={reqValuePredicateLimit} onChange={(e) => setReqValuePredicateLimit(parseInt(e.target.value))} />
                    </div>
                  </div>
                )}

                {reqType === 'course' && (
                  <div className="space-y-2">
                    <Label>Mata Kuliah Prasyarat</Label>
                    <FullWindowPicker
                      title="Pilih Mata Kuliah Prasyarat"
                      description="Pilih mata kuliah yang wajib lulus sebagai prasyarat Tugas Akhir."
                      multiple={false}
                      columns={2}
                      placeholder="Pilih matkul..."
                      searchPlaceholder="Cari kode atau nama mata kuliah..."
                      options={(courses || []).map((c: any) => ({
                        value: c.id,
                        code: c.code,
                        label: c.name,
                      }))}
                      selectedValues={reqValueCourseId ? [reqValueCourseId] : []}
                      onChange={(vals) => setReqValueCourseId(vals[0] || '')}
                    />
                  </div>
                )}

                {reqType === 'auto_fill' && (
                  <div className="space-y-2">
                    <Label>Pilih Data Otomatis</Label>
                    <Select value={reqValueAutoFill} onValueChange={setReqValueAutoFill}>
                      <SelectTrigger><SelectValue placeholder="Pilih data..." /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="student_name">Profil: Nama Lengkap</SelectItem>
                        <SelectItem value="student_nim">Profil: NIM / NIK</SelectItem>
                        <SelectItem value="student_prodi">Profil: Program Studi</SelectItem>
                        <SelectItem value="student_gender">Profil: Jenis Kelamin</SelectItem>
                        <SelectItem value="ta_title">Tugas Akhir: Judul</SelectItem>
                        <SelectItem value="ta_type">Tugas Akhir: Jenis</SelectItem>
                        <SelectItem value="ta_advisors">Tugas Akhir: Dosen Pembimbing</SelectItem>
                        <SelectItem value="ta_phase">Tugas Akhir: Fase Saat Ini</SelectItem>
                        <SelectItem value="doc_pengesahan_sempro">Dokumen: Pengesahan Seminar Proposal</SelectItem>
                        <SelectItem value="doc_pengesahan_ta">Dokumen: Pengesahan Tugas Akhir</SelectItem>
                        <SelectItem value="doc_kartu_bimbingan">Dokumen: Kartu Bimbingan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="flex flex-row items-center justify-between rounded-lg border p-4 mt-2">
                  <div className="space-y-0.5">
                    <Label className="text-base">Wajib Dipenuhi (Required)</Label>
                    <p className="text-sm text-muted-foreground">Jika aktif, sistem akan menolak pendaftaran jika syarat ini gagal.</p>
                  </div>
                  <Switch checked={reqIsRequired} onCheckedChange={setReqIsRequired} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsReqDialogOpen(false)}>Batal</Button>
                <Button onClick={() => saveReqMutation.mutate()} disabled={!reqName || saveReqMutation.isPending}>Simpan Syarat</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="umum">Pra-Syarat Umum</TabsTrigger>
              <TabsTrigger value="pengajuan_judul">Pengajuan Judul</TabsTrigger>
              <TabsTrigger value="sempro">Seminar Proposal</TabsTrigger>
              <TabsTrigger value="sidang">Sidang Akhir</TabsTrigger>
            </TabsList>
            
            <TabsContent value={activeTab} className="m-0">
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama Persyaratan</TableHead>
                      <TableHead>Cakupan</TableHead>
                      <TableHead>Jenis Validasi</TableHead>
                      <TableHead>Parameter</TableHead>
                      <TableHead className="w-24">Wajib</TableHead>
                      <TableHead className="w-32">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeTab === 'umum' ? (
                      taRequirements?.filter(r => r.phase === 'umum').length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Belum ada persyaratan di fase ini.</TableCell>
                        </TableRow>
                      ) : (
                        taRequirements?.filter(r => r.phase === 'umum').map((req: any, index: number, arr: any[]) =>
                          renderReqRow(req, index, arr, false)
                        )
                      )
                    ) : (
                      <>
                        {/* Kelompok Syarat Umum */}
                        <TableRow className="bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-50/70 border-b border-blue-100 dark:border-blue-900/40">
                          <TableCell colSpan={6} className="py-2.5 px-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                                📋 Syarat Umum (Berlaku Otomatis untuk Semua Fase)
                              </span>
                              <Badge variant="outline" className="text-[11px] bg-background text-blue-700 dark:text-blue-300 border-blue-200 font-medium">
                                {(taRequirements?.filter(r => r.phase === 'umum') || []).length} Syarat Umum
                              </Badge>
                            </div>
                          </TableCell>
                        </TableRow>

                        {(taRequirements?.filter(r => r.phase === 'umum') || []).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center text-muted-foreground py-4 text-xs italic">
                              Belum ada syarat umum yang disetel di tab Pra-Syarat Umum.
                            </TableCell>
                          </TableRow>
                        ) : (
                          (taRequirements?.filter(r => r.phase === 'umum') || []).map((req: any, index: number, arr: any[]) =>
                            renderReqRow(req, index, arr, true)
                          )
                        )}

                        {/* Kelompok Syarat Khusus Fase */}
                        <TableRow className="bg-muted/40 hover:bg-muted/40 border-y">
                          <TableCell colSpan={6} className="py-2.5 px-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                🎯 Syarat Khusus Fase: {
                                  activeTab === 'pengajuan_judul' ? 'Pengajuan Judul' :
                                  activeTab === 'sempro' ? 'Seminar Proposal' : 'Sidang Akhir'
                                }
                              </span>
                              <Badge variant="secondary" className="text-[11px]">
                                {(taRequirements?.filter(r => r.phase === activeTab) || []).length} Syarat Khusus
                              </Badge>
                            </div>
                          </TableCell>
                        </TableRow>

                        {(taRequirements?.filter(r => r.phase === activeTab) || []).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center text-muted-foreground py-6 text-sm">
                              Belum ada syarat khusus tambahan untuk fase ini. Tekan tombol &quot;+ Tambah Syarat&quot; untuk menambahkan syarat khusus.
                            </TableCell>
                          </TableRow>
                        ) : (
                          (taRequirements?.filter(r => r.phase === activeTab) || []).map((req: any, index: number, arr: any[]) =>
                            renderReqRow(req, index, arr, false)
                          )
                        )}
                      </>
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Card 3: Rubrik Penilaian Seminar Proposal & Sidang Tugas Akhir */}
      <TaRubricManagerCard />
    </div>
  );
};
