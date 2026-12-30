import React, { useState, useEffect } from 'react';
import { Layout } from '@/components/layout/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { FileText, Clock, CheckCircle2, XCircle, AlertCircle, RefreshCw, Plus, Calendar, MessageSquare, Save, Undo2, Eye, Edit2, Trash2, ArrowLeft, Printer, ShieldCheck, Send, FileCheck, BookOpen, GraduationCap, ExternalLink, Award, MapPin } from 'lucide-react';
import { SeminarDocumentViewerModal } from '@/components/document/SeminarDocumentViewerModal';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAcademicPeriod } from '@/hooks/useAcademicPeriod';
import { calculateSemester } from '@/utils/academicHelpers';
import { TATimeline } from './TATimeline';
import { SeminarRegistrationForm } from './SeminarRegistrationForm';
import { KartuBimbinganViewerModal } from '@/components/document/KartuBimbinganViewerModal';
import { parseApprovalsFromComments, useTaApprovalActions, cleanCommentsForDisplay, getDocApproval, parseTitleRevisionFromComments, serializeTitleRevisionToComments } from '@/lib/documentApprovals';

export default function TugasAkhirMahasiswa() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const { activeAcademicYear, activeSemester } = useAcademicPeriod();
  const { requestApproval, cancelRequestApproval } = useTaApprovalActions();
  
  const [selectedType, setSelectedType] = useState('');
  const [title, setTitle] = useState('');
  const [documentLink, setDocumentLink] = useState('');
  const [comments, setComments] = useState('');
  
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [generalErrors, setGeneralErrors] = useState<string[]>([]);

  // Print Card State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printTemplateCode, setPrintTemplateCode] = useState<string>('kartu_bimbingan_ta');

  // Seminar Document Modal State
  const [isSeminarDocModalOpen, setIsSeminarDocModalOpen] = useState(false);
  const [selectedSeminarForDoc, setSelectedSeminarForDoc] = useState<any>(null);
  const [seminarDocInitialType, setSeminarDocInitialType] = useState<'berita_acara' | 'lembar_nilai' | 'surat_tugas'>('berita_acara');

  const openSeminarDoc = (sem: any, type: 'berita_acara' | 'lembar_nilai' | 'surat_tugas' = 'berita_acara') => {
    setSelectedSeminarForDoc(sem);
    setSeminarDocInitialType(type);
    setIsSeminarDocModalOpen(true);
  };

  // Add Log State
  const [isAddLogOpen, setIsAddLogOpen] = useState(false);
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [logDosenId, setLogDosenId] = useState('');
  const [logProblem, setLogProblem] = useState('');
  const [logSolution, setLogSolution] = useState('');

  // Edit Response Log State (Mahasiswa)
  const [editingLog, setEditingLog] = useState<any>(null);
  const [editSolution, setEditSolution] = useState('');

  // Edit Document Link State (Mahasiswa)
  const [isEditDocLinkOpen, setIsEditDocLinkOpen] = useState(false);
  const [newDocLink, setNewDocLink] = useState('');

  // Revision & Rejection State
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isReviseOpen, setIsReviseOpen] = useState(false);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [editSubmissionId, setEditSubmissionId] = useState<string | null>(null);

  // Approved Title Revision State (Mahasiswa)
  const [titleRevisionTarget, setTitleRevisionTarget] = useState<any>(null);
  const [revisedTitleInput, setRevisedTitleInput] = useState('');
  const [revisedTitleReason, setRevisedTitleReason] = useState('');

  const openTitleRevisionModal = (targetSub: any) => {
    const currentRev = parseTitleRevisionFromComments(targetSub?.comments);
    setTitleRevisionTarget(targetSub);
    setRevisedTitleInput(
      currentRev?.status === 'pending' && currentRev.proposed_title
        ? currentRev.proposed_title
        : targetSub?.title || ''
    );
    setRevisedTitleReason(currentRev?.status === 'pending' ? (currentRev.reason || '') : '');
  };

  const { data: myProfile } = useQuery({
    queryKey: ['my_profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user?.id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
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

  const allowDeleteApproved = appSettings?.ta_allow_student_delete_submission === 'true';

  const { data: mySubmissions, isLoading: subLoading } = useQuery({
    queryKey: ['my_ta_submissions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ta_submissions')
        .select('*, ta_types(name), ta_advisors(role, profiles(id, full_name, nip, signature_url, paraf_url))')
        .eq('student_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
  });

  const mySubmission = selectedSubmissionId 
    ? mySubmissions?.find((s: any) => s.id === selectedSubmissionId) 
    : null;

  const { data: consultationLogs, isLoading: logsLoading } = useQuery({
    queryKey: ['my_ta_logs', mySubmission?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ta_consultation_logs')
        .select('*, profiles:dosen_id(id, full_name, nip, signature_url, paraf_url)')
        .eq('submission_id', mySubmission.id)
        .order('date', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!mySubmission?.id && mySubmission?.status === 'approved'
  });

  const { data: phases } = useQuery({
    queryKey: ['ta_phases', mySubmission?.type_id],
    queryFn: async () => {
      if (!mySubmission?.type_id) return [];
      const { data, error } = await supabase
        .from('ta_master_phases')
        .select('*')
        .eq('ta_type_id', mySubmission.type_id)
        .eq('is_active', true)
        .order('order_num');
      if (error) throw error;
      return data;
    },
    enabled: !!mySubmission?.type_id && mySubmission?.status === 'approved'
  });

  const { data: milestones, isLoading: milestonesLoading } = useQuery({
    queryKey: ['my_ta_milestones', mySubmission?.id],
    queryFn: async () => {
      if (!mySubmission?.id) return [];
      const { data, error } = await supabase
        .from('ta_milestones')
        .select('*, phase:ta_master_phases(name)')
        .eq('submission_id', mySubmission.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!mySubmission?.id && mySubmission?.status === 'approved'
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string, status: string }) => {
      const { error } = await supabase
        .from('ta_milestones')
        .update({ status })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_milestones'] });
      if (variables.status === 'completed') {
        toast.success('Sub-target ditandai selesai');
      } else {
        toast.info('Status sub-target dibatalkan');
      }
    }
  });

  const { data: mySeminars, refetch: refetchMySeminars } = useQuery({
    queryKey: ['my_ta_seminars', mySubmission?.id],
    queryFn: async () => {
      if (!mySubmission?.id) return [];
      const { data, error } = await supabase
        .from('ta_seminars')
        .select(`
          *,
          chairperson:chairperson_id(id, full_name, nip, signature_url),
          ta_submissions(
            id, title,
            profiles:student_id(id, full_name, nim, program, gender)
          ),
          ta_examiners(
            id, role, examiner_type, examiner_name, examiner_nip,
            score, scores_detail, revision_notes, signed_at, signature_url,
            profiles:dosen_id(id, full_name, nip, signature_url)
          )
        `)
        .eq('submission_id', mySubmission.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!mySubmission?.id
  });

  const cancelSeminarMutation = useMutation({
    mutationFn: async (seminarId: string) => {
      const { error } = await supabase.from('ta_seminars').delete().eq('id', seminarId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Pendaftaran seminar berhasil dibatalkan');
      queryClient.invalidateQueries({ queryKey: ['my_ta_seminars'] });
    },
    onError: (err: any) => {
      toast.error('Gagal membatalkan pendaftaran: ' + err.message);
    }
  });

  const { data: taTypes, isLoading: typesLoading } = useQuery({
    queryKey: ['ta_types_student'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ta_types').select('*').order('name');
      if (error) throw error;
      return data;
    }
  });
  
  const { data: taRequirements } = useQuery({
    queryKey: ['ta_requirements_student'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ta_requirements').select('*').order('order_num', { ascending: true }).order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    }
  });

  const { data: instrumenPenilaian } = useQuery({
    queryKey: ['instrumen_penilaian_student'],
    queryFn: async () => {
      const { data, error } = await supabase.from('instrumen_penilaian').select('*').order('rentang_max', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  const { data: myGrades } = useQuery({
    queryKey: ['my_grades_student', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('grades').select('*, courses(id, name, sks)').eq('student_profile_id', user?.id);
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
  });

  const validateRequirements = (phase: string, typeId: string | null) => {
    if (!taRequirements || !instrumenPenilaian || !myGrades || !myProfile) return [];

    const reqsToEval = taRequirements.filter(req => {
      if (req.phase !== phase) return false;
      if (req.is_general) return true;
      if (typeId && req.type_id === typeId) return true;
      return false;
    });

    const errors: string[] = [];
    const mySemester = calculateSemester(myProfile?.enrollment_year, activeAcademicYear?.name, activeSemester?.name) || 1;

    const totalSKS = myGrades.reduce((sum, g) => sum + (g.final_score > 50 ? (g.courses?.sks || 0) : 0), 0);

    const predicateCounts: Record<string, number> = {};
    myGrades.forEach(grade => {
      const instrumen = instrumenPenilaian.find(i => grade.final_score >= i.rentang_min && grade.final_score <= i.rentang_max);
      if (instrumen) predicateCounts[instrumen.id] = (predicateCounts[instrumen.id] || 0) + 1;
    });

    const passedCourseIds = myGrades.filter(g => g.final_score > 50).map(g => g.courses?.id);

    reqsToEval.forEach(req => {
      if (req.req_type === 'min_semester') {
        const min = req.req_value?.min || 1;
        if (mySemester < min) {
          if (req.is_required) errors.push(`${req.name}: Minimal semester ${min} (Anda semester ${mySemester}).`);
        }
      } else if (req.req_type === 'min_sks') {
        const min = req.req_value?.min || 1;
        if (totalSKS < min) {
          if (req.is_required) errors.push(`${req.name}: Minimal SKS lulus ${min} (SKS Anda ${totalSKS}).`);
        }
      } else if (req.req_type === 'predicate') {
        const predId = req.req_value?.predicate_id;
        const maxLimit = req.req_value?.max_count || 0;
        const count = predicateCounts[predId] || 0;
        if (count > maxLimit) {
          const predName = instrumenPenilaian.find(i => i.id === predId)?.predikat || 'Unknown';
          if (req.is_required) errors.push(`${req.name}: Maksimal ${maxLimit} nilai ${predName} (Anda memiliki ${count}).`);
        }
      } else if (req.req_type === 'course') {
        const courseIds = req.req_value?.course_ids || [];
        const hasPassedAll = courseIds.every((id: string) => passedCourseIds.includes(id));
        if (!hasPassedAll && req.is_required) {
          errors.push(`${req.name}: Anda belum lulus mata kuliah prasyarat.`);
        }
      } else if (req.req_type === 'auto_fill') {
        const field = req.req_value?.field;
        const currentApprovalState = parseApprovalsFromComments(mySubmission?.comments);
        if (field === 'doc_pengesahan_sempro' && req.is_required) {
          const app = getDocApproval(currentApprovalState, 'surat_pengesahan_proposal');
          if (!app.signers?.advisor_1?.is_approved) {
            errors.push(`${req.name}: Surat Pengesahan Proposal belum disahkan oleh Dosen Pembimbing.`);
          }
        } else if (field === 'doc_pengesahan_ta' && req.is_required) {
          const app = getDocApproval(currentApprovalState, 'surat_pengesahan_tugas_akhir');
          if (!app.signers?.advisor_1?.is_approved) {
            errors.push(`${req.name}: Surat Pengesahan Tugas Akhir belum disahkan oleh Dosen Pembimbing.`);
          }
        } else if (field === 'doc_kartu_bimbingan' && req.is_required) {
          const app = getDocApproval(currentApprovalState, 'kartu_bimbingan_ta');
          if (!app.signers?.advisor_1?.is_approved && !app.signers?.kaprodi?.is_approved) {
            errors.push(`${req.name}: Kartu Bimbingan belum disahkan resmi.`);
          }
        }
      }
    });

    return errors;
  };

  useEffect(() => {
    const genErrs = validateRequirements('umum', null);
    setGeneralErrors(genErrs);

    if (selectedType) {
      const specErrs = validateRequirements('pengajuan_judul', selectedType);
      setValidationErrors(specErrs);
    } else {
      setValidationErrors([]);
    }
  }, [selectedType, taRequirements, instrumenPenilaian, myGrades, myProfile, mySubmission]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not logged in');
      
      const { data, error } = await supabase.from('ta_submissions').insert({
        student_id: user.id,
        type_id: selectedType,
        title,
        document_link: documentLink,
        comments
      }).select().single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      toast.success('Berhasil mengajukan Tugas Akhir');
      setIsCreatingNew(false);
    },
    onError: (error: any) => {
      toast.error('Gagal mengajukan: ' + error.message);
    }
  });

  const updateSubmissionMutation = useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const { data, error } = await supabase
        .from('ta_submissions')
        .update({
          type_id: selectedType,
          title,
          document_link: documentLink,
          comments,
          status: 'pending'
        })
        .eq('id', id)
        .select().single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      toast.success('Berhasil memperbarui pengajuan Tugas Akhir');
      setIsCreatingNew(false);
      setSelectedSubmissionId(null);
    },
    onError: (error: any) => {
      toast.error('Gagal memperbarui: ' + error.message);
    }
  });

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const deleteSubmissionMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ta_submissions').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['my_ta_submission', user?.id] });
      toast.success('Pengajuan berhasil dihapus');
      setDeleteId(null);
      setSelectedSubmissionId(null);
    },
    onError: (error: any) => {
      toast.error('Gagal menghapus: ' + error.message);
      setDeleteId(null);
    }
  });

  const updateDocLinkMutation = useMutation({
    mutationFn: async (updatedLink: string) => {
      if (!mySubmission?.id) throw new Error('Tidak ada data tugas akhir aktif');
      const { data, error } = await supabase
        .from('ta_submissions')
        .update({
          document_link: updatedLink,
          updated_at: new Date().toISOString(),
        })
        .eq('id', mySubmission.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['my_ta_submission', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['ta_submission'] });
      queryClient.invalidateQueries({ queryKey: ['ta_submissions'] });
      queryClient.invalidateQueries({ queryKey: ['dosen_ta_students'] });
      toast.success('Link dokumen proposal berhasil diperbarui');
      setIsEditDocLinkOpen(false);
    },
    onError: (err: any) => {
      toast.error('Gagal memperbarui link dokumen: ' + err.message);
    },
  });

  const requestTitleRevisionMutation = useMutation({
    mutationFn: async () => {
      if (!titleRevisionTarget?.id) throw new Error('Data pengajuan tidak ditemukan');
      const nextTitle = revisedTitleInput.trim();
      if (!nextTitle) throw new Error('Judul revisi wajib diisi');
      if (nextTitle === String(titleRevisionTarget.title || '').trim()) {
        throw new Error('Judul baru harus berbeda dari judul yang sudah disetujui saat ini');
      }

      const nextComments = serializeTitleRevisionToComments(titleRevisionTarget.comments, {
        status: 'pending',
        proposed_title: nextTitle,
        previous_title: titleRevisionTarget.title,
        reason: revisedTitleReason.trim() || undefined,
        requested_at: new Date().toISOString(),
      });

      const { data, error } = await supabase
        .from('ta_submissions')
        .update({
          comments: nextComments,
          updated_at: new Date().toISOString(),
        })
        .eq('id', titleRevisionTarget.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['my_ta_submission', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['admin_ta_submissions'] });
      queryClient.invalidateQueries({ queryKey: ['kaprodi_ta_approvals'] });
      queryClient.invalidateQueries({ queryKey: ['dosen_ta_students'] });
      toast.success('Pengajuan revisi judul berhasil dikirim. Menunggu persetujuan Admin / Sub-Admin.');
      setTitleRevisionTarget(null);
      setRevisedTitleInput('');
      setRevisedTitleReason('');
    },
    onError: (err: any) => {
      toast.error('Gagal mengajukan revisi judul: ' + err.message);
    },
  });

  const cancelTitleRevisionMutation = useMutation({
    mutationFn: async (targetSub: any) => {
      if (!targetSub?.id) throw new Error('Data pengajuan tidak ditemukan');
      const nextComments = serializeTitleRevisionToComments(targetSub.comments, null);
      const { error } = await supabase
        .from('ta_submissions')
        .update({
          comments: nextComments || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetSub.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submissions', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['my_ta_submission', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['admin_ta_submissions'] });
      toast.success('Pengajuan revisi judul dibatalkan');
    },
    onError: (err: any) => {
      toast.error('Gagal membatalkan revisi judul: ' + err.message);
    },
  });

  const reviseMutation = useMutation({
    mutationFn: async () => {
      if (!mySubmission) throw new Error('Tidak ada pengajuan yang direvisi');

      const { data, error } = await supabase
        .from('ta_submissions')
        .update({
          title,
          document_link: documentLink,
          comments,
          status: 'pending' // Reset status
        })
        .eq('id', mySubmission.id)
        .select().single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my_ta_submission', user?.id] });
      toast.success('Berhasil mengirim perbaikan pengajuan');
      setIsReviseOpen(false);
    },
    onError: (error: any) => {
      toast.error('Gagal mengirim perbaikan: ' + error.message);
    }
  });

  const addLogMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('ta_consultation_logs')
        .insert({
          submission_id: mySubmission.id,
          dosen_id: logDosenId,
          date: logDate,
          problem: logProblem,
          solution: logSolution.trim() || null,
          status: 'pending'
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Log bimbingan berhasil dikirim.');
      queryClient.invalidateQueries({ queryKey: ['my_ta_logs'] });
      setIsAddLogOpen(false);
      setLogProblem('');
      setLogSolution('');
      setLogDosenId('');
    },
    onError: (e: any) => toast.error('Gagal menambahkan log: ' + e.message)
  });

  const updateLogResponseMutation = useMutation({
    mutationFn: async () => {
      if (!editingLog) return;
      const { error } = await supabase
        .from('ta_consultation_logs')
        .update({
          solution: editSolution.trim() || null,
        })
        .eq('id', editingLog.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Respons bimbingan berhasil disimpan.');
      queryClient.invalidateQueries({ queryKey: ['my_ta_logs'] });
      setEditingLog(null);
      setEditSolution('');
    },
    onError: (e: any) => toast.error('Gagal menyimpan respons: ' + e.message)
  });

  const openStudentLogResponse = (log: any) => {
    setEditingLog(log);
    setEditSolution(log.solution || '');
  };

  const openReviseModal = () => {
    setTitle(mySubmission.title);
    setDocumentLink(mySubmission.document_link || '');
    setComments(mySubmission.comments || '');
    setSelectedType(mySubmission.type_id || '');
    setIsReviseOpen(true);
  };

  const openNewSubmission = () => {
    setIsCreatingNew(true);
    setEditSubmissionId(null);
    setTitle('');
    setDocumentLink('');
    setComments('');
    setSelectedType('');
  };

  
  const renderSeminarContent = (phase: 'sempro' | 'sidang') => {
    if (!mySubmission || mySubmission.status !== 'approved') {
      return (
        <Card>
          <CardHeader>
            <CardTitle>
              {phase === 'sempro' ? 'Pendaftaran Seminar Proposal' : 'Pendaftaran Sidang Akhir'}
            </CardTitle>
            <CardDescription>
              {phase === 'sempro'
                ? 'Ajukan jadwal seminar proposal Anda di sini.'
                : 'Ajukan jadwal sidang akhir setelah bimbingan Anda selesai.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="py-10 text-center text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <p>Anda belum memiliki pengajuan Tugas Akhir yang disetujui Kaprodi.</p>
          </CardContent>
        </Card>
      );
    }

    const seminar = mySeminars?.find((s: any) => s.type === phase);

    if (!seminar) {
      return (
        <SeminarRegistrationForm
          phase={phase}
          submission={mySubmission}
          profile={myProfile}
          requirements={taRequirements || []}
          grades={myGrades || []}
          instrumenPenilaian={instrumenPenilaian || []}
          semester={calculateSemester(myProfile?.enrollment_year, activeAcademicYear?.name, activeSemester?.name) || 1}
        />
      );
    }

    const isScheduled = seminar.status === 'scheduled';
    const isFinished = seminar.status === 'finished' || seminar.status === 'completed';
    const isPending = seminar.status === 'pending';
    const isRejected = seminar.status === 'rejected' || seminar.status === 'cancelled';

    const examiners = Array.isArray(seminar.ta_examiners) ? seminar.ta_examiners : [];

    let statusKelulusanLabel = 'Lulus dengan Catatan Revisi';
    if (seminar.result_status === 'lulus_tanpa_revisi') statusKelulusanLabel = 'LULUS MURNI (TANPA REVISI)';
    else if (seminar.result_status === 'lulus_revisi_ringan') statusKelulusanLabel = 'LULUS DENGAN REVISI RINGAN';
    else if (seminar.result_status === 'lulus_revisi_berat') statusKelulusanLabel = 'LULUS DENGAN REVISI SUBSTANSIAL';
    else if (seminar.result_status === 'mengulang') statusKelulusanLabel = 'TIDAK LULUS (MENGULANG SIDANG)';

    return (
      <div className="space-y-6">
        <Card className="border-2 shadow-sm">
          <CardHeader className="pb-3 border-b bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant={isFinished ? 'default' : isScheduled ? 'secondary' : isRejected ? 'destructive' : 'outline'} className="text-xs">
                    {isFinished ? 'Ujian Selesai' : isScheduled ? 'Jadwal Ditetapkan' : isRejected ? 'Ditolak' : 'Menunggu Verifikasi & Jadwal'}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Fase: {phase === 'sempro' ? 'Seminar Proposal' : 'Sidang Munaqasyah TA'}
                  </span>
                </div>
                <CardTitle className="text-lg sm:text-xl">
                  {phase === 'sempro' ? 'Status & Lembar Seminar Proposal' : 'Status & Lembar Sidang Tugas Akhir'}
                </CardTitle>
                <CardDescription className="text-xs">
                  Judul: <strong className="text-foreground">{mySubmission.title}</strong>
                </CardDescription>
              </div>

              {(isScheduled || isFinished) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openSeminarDoc(seminar, 'berita_acara')}
                    className="h-8 text-xs gap-1 border-primary/40 hover:bg-primary/10 text-primary"
                  >
                    <FileText className="w-3.5 h-3.5" /> Berita Acara
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openSeminarDoc(seminar, 'lembar_nilai')}
                    className="h-8 text-xs gap-1 border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  >
                    <Award className="w-3.5 h-3.5" /> Lembar Nilai
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openSeminarDoc(seminar, 'surat_tugas')}
                    className="h-8 text-xs gap-1"
                  >
                    <FileCheck className="w-3.5 h-3.5" /> Surat Tugas
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-6">
            {isPending && (
              <Alert className="bg-amber-500/10 border-amber-300 text-amber-800 dark:text-amber-300">
                <Clock className="w-4 h-4 text-amber-600" />
                <AlertTitle className="font-semibold text-xs sm:text-sm">Pendaftaran Berhasil Diajukan</AlertTitle>
                <AlertDescription className="text-xs mt-1">
                  Berkas pendaftaran Anda telah tercatat dan saat ini sedang dalam proses verifikasi oleh Tim Akademik/Kaprodi. Jadwal pelaksanaan dan susunan dewan penguji akan segera diterbitkan di halaman ini.
                  <div className="mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs border-amber-400 hover:bg-amber-100 text-amber-900"
                      onClick={() => {
                        if (confirm('Apakah Anda yakin ingin membatalkan pendaftaran seminar ini?')) {
                          cancelSeminarMutation.mutate(seminar.id);
                        }
                      }}
                      disabled={cancelSeminarMutation.isPending}
                    >
                      Batalkan Pengajuan
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {isRejected && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertTitle>Pendaftaran Ditolak</AlertTitle>
                <AlertDescription className="text-xs mt-1">
                  Pendaftaran Anda belum dapat dilanjutkan. Silakan periksa kembali kelengkapan syarat atau hubungi admin prodi.
                  <div className="mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => cancelSeminarMutation.mutate(seminar.id)}
                    >
                      Daftar Ulang
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {(isScheduled || isFinished) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-lg border bg-card space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-primary" /> Waktu Pelaksanaan
                  </span>
                  <p className="text-sm font-semibold">
                    {seminar.schedule_date
                      ? new Date(seminar.schedule_date).toLocaleDateString('id-ID', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })
                      : 'Belum dijadwalkan'}
                  </p>
                  {seminar.schedule_date && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Pukul {new Date(seminar.schedule_date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                    </p>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border bg-card space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary" /> Ruangan / Tempat
                  </span>
                  <p className="text-sm font-semibold">{seminar.room || 'Ruang Sidang STITMA'}</p>
                  <p className="text-xs text-muted-foreground">Kampus STIT Madani Yogyakarta</p>
                </div>

                <div className="p-3.5 rounded-lg border bg-card space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-primary" /> Ketua Sidang
                  </span>
                  <p className="text-sm font-semibold truncate">
                    {seminar.chairperson?.full_name || seminar.chairperson_name || 'Menunggu penetapan'}
                  </p>
                  {seminar.chairperson_signed_at ? (
                    <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300">
                      ✓ Telah Mengesahkan
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">Pimpinan Sidang</span>
                  )}
                </div>
              </div>
            )}

            {(isScheduled || isFinished) && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Susunan Dewan Penguji
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {examiners.length === 0 ? (
                    <div className="col-span-full text-xs text-muted-foreground italic py-2">
                      Susunan dewan penguji sedang disiapkan oleh Admin Program Studi.
                    </div>
                  ) : (
                    examiners.map((ex: any, idx: number) => {
                      const exName = ex.examiner_name || ex.profiles?.full_name || 'Dosen Penguji';
                      const hasScored = ex.score !== null && ex.score !== undefined;
                      return (
                        <div key={ex.id || idx} className="p-3 rounded-lg border bg-muted/20 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <Badge variant="outline" className="text-[10px] font-medium">
                                {ex.role || ('Penguji ' + (idx + 1))}
                              </Badge>
                              {hasScored ? (
                                <Badge className="bg-emerald-500/10 text-emerald-700 text-[10px] border-emerald-300">
                                  Sudah Menilai
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[10px]">
                                  Menunggu Nilai
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs font-semibold">{exName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {ex.examiner_nip || ex.profiles?.nip || (ex.examiner_type === 'external' ? 'Dosen Tamu' : '-')}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {(isFinished || seminar.final_score !== null) && (
              <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/5 via-teal-500/5 to-cyan-500/5 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-500/20 pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      Hasil Keputusan Dewan Penguji
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-foreground">
                      {statusKelulusanLabel}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-[11px] text-muted-foreground block">Nilai Rata-rata</span>
                      <span className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400">
                        {seminar.final_score ?? '-'}
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                      {seminar.final_grade || 'A'}
                    </div>
                  </div>
                </div>

                {seminar.revision_deadline && (
                  <div className="flex items-center gap-2 text-xs bg-amber-500/10 border border-amber-300/60 rounded-md p-2.5 text-amber-900 dark:text-amber-200">
                    <Clock className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>
                      Batas Akhir Penyerahan Naskah Revisi: <strong>{new Date(seminar.revision_deadline).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-primary" /> Rangkuman Catatan & Arahan Revisi:
                  </h4>
                  {examiners.some((e: any) => e.revision_notes && e.revision_notes.trim()) ? (
                    <div className="space-y-2">
                      {examiners
                        .filter((e: any) => e.revision_notes && e.revision_notes.trim())
                        .map((e: any, idx: number) => (
                          <div key={idx} className="p-3 rounded-lg bg-background border text-xs space-y-1">
                            <div className="font-semibold text-primary">
                              • {e.role} ({e.examiner_name || e.profiles?.full_name || 'Dosen Penguji'}):
                            </div>
                            <p className="whitespace-pre-line text-muted-foreground pl-3">
                              {e.revision_notes}
                            </p>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic bg-background p-3 rounded-lg border">
                      Tidak ada catatan revisi khusus atau naskah dinyatakan disetujui tanpa perubahan substansial.
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>

          {(isScheduled || isFinished) && (
            <CardFooter className="bg-muted/10 border-t py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Dokumen digital resmi dilengkapi QR-Code verifikasi STITMA.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => openSeminarDoc(seminar, 'berita_acara')}
                >
                  <Printer className="w-3.5 h-3.5" /> Buka & Cetak Dokumen Lengkap
                </Button>
              </div>
            </CardFooter>
          )}
        </Card>
      </div>
    );
  };

  if (subLoading || typesLoading) return <Layout><div className="container py-8 text-center">Memuat data...</div></Layout>;

  return (
    <Layout>
      <div className="container py-8 max-w-5xl mx-auto">
        <h1 className="text-3xl font-bold mb-6 tracking-tight">Tugas Akhir</h1>
        
        {generalErrors.length > 0 && !mySubmission && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Tidak Memenuhi Syarat Akademik Umum</AlertTitle>
            <AlertDescription>
              <ul className="list-disc list-inside mt-2">
                {generalErrors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
              <p className="mt-2 text-sm opacity-90">Hubungi akademik jika Anda merasa ada kesalahan pada data nilai/semester Anda.</p>
            </AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="bimbingan" className="space-y-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <TabsList className="w-full sm:w-auto grid grid-cols-3">
              <TabsTrigger value="bimbingan">Judul & Bimbingan</TabsTrigger>
              <TabsTrigger value="seminar" disabled={!mySubmission || mySubmission.status !== 'approved' || isCreatingNew}>Seminar Proposal</TabsTrigger>
              <TabsTrigger value="sidang" disabled={!mySubmission || mySubmission.status !== 'approved' || isCreatingNew}>Sidang Akhir</TabsTrigger>
            </TabsList>
            
            {mySubmission && !isCreatingNew && (
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setSelectedSubmissionId(null)}>
                  <ArrowLeft className="w-4 h-4 mr-2" /> Kembali ke Daftar
                </Button>
                {(mySubmission.status !== 'approved' || allowDeleteApproved) && (
                  <Button variant="destructive" size="sm" onClick={() => setDeleteId(mySubmission.id)}>
                    <Trash2 className="w-4 h-4 mr-1" /> Hapus Judul
                  </Button>
                )}
              </div>
            )}
          </div>

          <TabsContent value="bimbingan" className="space-y-6">
            {!isCreatingNew && !mySubmission && mySubmissions && mySubmissions.length > 0 ? (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Daftar Pengajuan Tugas Akhir</CardTitle>
                    <CardDescription>Pantau status dan riwayat judul tugas akhir yang Anda ajukan.</CardDescription>
                  </div>
                  <Button onClick={openNewSubmission} size="sm">
                    <Plus className="w-4 h-4 mr-2" /> Ajukan Judul Baru
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Judul</TableHead>
                          <TableHead>Jenis</TableHead>
                          <TableHead>Tanggal</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {mySubmissions.map((sub: any) => {
                          const titleRevision = parseTitleRevisionFromComments(sub.comments);
                          return (
                          <TableRow key={sub.id}>
                            <TableCell className="font-medium whitespace-normal text-justify" title={sub.title}>
                              <div>{sub.title}</div>
                              {sub.status === 'approved' && titleRevision?.status === 'pending' && (
                                <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-normal text-amber-800 text-left">
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Revisi judul menunggu persetujuan: <strong>&ldquo;{titleRevision.proposed_title}&rdquo;</strong></span>
                                </div>
                              )}
                              {sub.status === 'approved' && titleRevision?.status === 'rejected' && (
                                <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-xs font-normal text-destructive text-left">
                                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>Revisi judul ditolak{titleRevision.review_notes ? `: ${titleRevision.review_notes}` : ''}</span>
                                </div>
                              )}
                            </TableCell>
                            <TableCell>{sub.ta_types?.name}</TableCell>
                            <TableCell className="whitespace-nowrap">{new Date(sub.created_at).toLocaleDateString('id-ID')}</TableCell>
                            <TableCell>
                              <Badge variant={
                                sub.status === 'approved' ? 'default' :
                                sub.status === 'rejected' ? 'destructive' :
                                sub.status === 'revision' ? 'secondary' : 'outline'
                              }>
                                {sub.status === 'approved' ? 'Disetujui' :
                                 sub.status === 'rejected' ? 'Ditolak' :
                                 sub.status === 'revision' ? 'Revisi' : 'Menunggu'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="outline" onClick={() => setSelectedSubmissionId(sub.id)} title="Lihat Detail">
                                  <Eye className="w-4 h-4" />
                                </Button>
                                {sub.status === 'approved' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1 text-xs"
                                    onClick={() => openTitleRevisionModal(sub)}
                                    title="Ajukan Revisi Judul"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Revisi Judul</span>
                                  </Button>
                                )}
                                {sub.status !== 'approved' && (
                                  <Button size="sm" variant="outline" onClick={() => {
                                    setTitle(sub.title);
                                    setDocumentLink(sub.document_link || '');
                                    setComments(sub.comments || '');
                                    setSelectedType(sub.type_id || '');
                                    setEditSubmissionId(sub.id);
                                    setIsCreatingNew(true);
                                  }} title="Edit">
                                    <Edit2 className="w-4 h-4" />
                                  </Button>
                                )}
                                {(sub.status !== 'approved' || allowDeleteApproved) && (
                                  <Button size="sm" variant="destructive" onClick={() => setDeleteId(sub.id)} title="Hapus">
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ) : (mySubmission && !isCreatingNew) ? (
              (() => {
                const activeTitleRevision = parseTitleRevisionFromComments(mySubmission.comments);
                return (
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                      <div className="min-w-0">
                        <CardTitle className="text-xl sm:text-2xl break-words">{mySubmission.title}</CardTitle>
                        <CardDescription className="text-base mt-1">Jenis: {mySubmission.ta_types?.name}</CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {mySubmission.status === 'approved' && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 text-xs"
                            onClick={() => openTitleRevisionModal(mySubmission)}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {activeTitleRevision?.status === 'pending' ? 'Ubah Revisi Judul' : 'Revisi Judul'}
                          </Button>
                        )}
                        <Badge className="text-sm px-3 py-1" variant={
                          mySubmission.status === 'approved' ? 'default' :
                          mySubmission.status === 'rejected' ? 'destructive' :
                          mySubmission.status === 'revision' ? 'secondary' : 'outline'
                        }>
                          {mySubmission.status === 'approved' && <CheckCircle2 className="w-4 h-4 mr-2 inline" />}
                          {mySubmission.status === 'rejected' && <XCircle className="w-4 h-4 mr-2 inline" />}
                          {mySubmission.status === 'revision' && <RefreshCw className="w-4 h-4 mr-2 inline" />}
                          {mySubmission.status === 'pending' && <Clock className="w-4 h-4 mr-2 inline" />}
                          {mySubmission.status === 'approved' ? 'Disetujui' :
                           mySubmission.status === 'rejected' ? 'Ditolak' :
                           mySubmission.status === 'revision' ? 'Revisi' : 'Menunggu Review'}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  
                  <CardContent className="space-y-6">
                    {/* Status Alerts */}
                    {mySubmission.status === 'approved' && activeTitleRevision?.status === 'pending' && (
                      <Alert className="border-amber-300 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200">
                        <Clock className="h-4 w-4 text-amber-600" />
                        <AlertTitle>Revisi Judul Menunggu Persetujuan Ulang</AlertTitle>
                        <AlertDescription className="mt-2 space-y-2 text-xs sm:text-sm">
                          <p>
                            Usulan judul baru Anda sedang menunggu persetujuan Admin atau Sub-Admin. Selama proses review, judul resmi aktif tetap menggunakan judul yang disetujui sebelumnya.
                          </p>
                          <div className="p-2.5 rounded-md bg-background/80 border border-amber-200 space-y-1">
                            <div><span className="font-semibold">Usulan Judul Baru:</span> {activeTitleRevision.proposed_title}</div>
                            {activeTitleRevision.reason && (
                              <div><span className="font-semibold">Alasan:</span> {activeTitleRevision.reason}</div>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => openTitleRevisionModal(mySubmission)}>
                              <Edit2 className="w-3.5 h-3.5 mr-1" /> Ubah Usulan
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs text-destructive hover:text-destructive"
                              disabled={cancelTitleRevisionMutation.isPending}
                              onClick={() => {
                                if (window.confirm('Batalkan pengajuan revisi judul ini?')) {
                                  cancelTitleRevisionMutation.mutate(mySubmission);
                                }
                              }}
                            >
                              Batalkan Pengajuan
                            </Button>
                          </div>
                        </AlertDescription>
                      </Alert>
                    )}

                    {mySubmission.status === 'approved' && activeTitleRevision?.status === 'rejected' && (
                      <Alert variant="destructive">
                        <XCircle className="h-4 w-4" />
                        <AlertTitle>Pengajuan Revisi Judul Ditolak</AlertTitle>
                        <AlertDescription className="mt-2 space-y-2 text-xs sm:text-sm">
                          <p><span className="font-semibold">Usulan Judul:</span> {activeTitleRevision.proposed_title}</p>
                          {activeTitleRevision.review_notes && (
                            <p><span className="font-semibold">Catatan Admin / Sub-Admin:</span> {activeTitleRevision.review_notes}</p>
                          )}
                          <Button size="sm" variant="outline" className="h-8 text-xs bg-background text-foreground" onClick={() => openTitleRevisionModal(mySubmission)}>
                            <RefreshCw className="w-3.5 h-3.5 mr-1" /> Ajukan Revisi Judul Ulang
                          </Button>
                        </AlertDescription>
                      </Alert>
                    )}

                    {mySubmission.status === 'approved' && activeTitleRevision?.status === 'approved' && (
                      <Alert className="border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <AlertTitle>Revisi Judul Telah Disetujui</AlertTitle>
                        <AlertDescription className="mt-1 text-xs sm:text-sm space-y-1">
                          {activeTitleRevision.previous_title && (
                            <p><span className="font-semibold">Judul Sebelumnya:</span> {activeTitleRevision.previous_title}</p>
                          )}
                          {activeTitleRevision.review_notes && (
                            <p><span className="font-semibold">Catatan Peninjau:</span> {activeTitleRevision.review_notes}</p>
                          )}
                        </AlertDescription>
                      </Alert>
                    )}
                    {mySubmission.status === 'rejected' && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Pengajuan Ditolak</AlertTitle>
                        <AlertDescription className="mt-2 space-y-4">
                          <p>Mohon maaf, pengajuan judul ini ditolak. Silakan ajukan judul baru dengan menghubungi Kaprodi atau membuat pengajuan baru dengan menekan tombol plus (+).</p>
                        </AlertDescription>
                      </Alert>
                    )}

                    {mySubmission.status === 'revision' && (
                      <Alert variant="default" className="border-secondary bg-secondary/10">
                        <RefreshCw className="h-4 w-4 text-secondary-foreground" />
                        <AlertTitle>Perlu Revisi</AlertTitle>
                        <AlertDescription className="mt-2 space-y-4">
                          <p>Pengajuan Anda dikembalikan untuk direvisi. Silakan perbaiki dokumen atau judul sesuai catatan.</p>
                          <Button variant="secondary" size="sm" onClick={openReviseModal}>
                            Perbaiki & Ajukan Ulang
                          </Button>
                        </AlertDescription>
                      </Alert>
                    )}

                    {/* Admin Comments */}
                    {mySubmission.comments && mySubmission.comments.includes('[Catatan Admin]') && (
                      <div className="p-4 bg-muted rounded-lg border">
                        <h3 className="text-sm font-semibold mb-2 flex items-center">
                          <MessageSquare className="w-4 h-4 mr-2" /> Catatan Admin / Prodi
                        </h3>
                        <p className="text-sm whitespace-pre-wrap">{cleanCommentsForDisplay(mySubmission.comments)}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
                      <div>
                        <h3 className="font-semibold mb-2 text-sm text-muted-foreground">Dosen Pembimbing</h3>
                        {mySubmission.ta_advisors?.length > 0 ? (
                          <ul className="space-y-2">
                            {mySubmission.ta_advisors.map((adv: any, i: number) => (
                              <li key={i} className="flex flex-col">
                                <span className="font-medium">{adv.profiles?.full_name}</span>
                                <span className="text-xs text-muted-foreground">{adv.role}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm italic">Belum ada pembimbing yang diplot.</p>
                        )}
                      </div>
                      
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <h3 className="font-semibold text-sm text-muted-foreground">Dokumen Pengajuan</h3>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-primary hover:bg-primary/10 gap-1 font-medium shrink-0"
                            onClick={() => {
                              setNewDocLink(mySubmission.document_link || '');
                              setIsEditDocLinkOpen(true);
                            }}
                            title="Ubah link dokumen proposal tugas akhir"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Ubah Link
                          </Button>
                        </div>
                        {mySubmission.document_link ? (
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <a 
                              href={mySubmission.document_link.startsWith('http') ? mySubmission.document_link : `https://${mySubmission.document_link}`} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-primary hover:underline inline-flex items-center text-sm font-medium max-w-full"
                            >
                              <FileText className="w-4 h-4 mr-1.5 shrink-0" /> Buka Dokumen Proposal
                              <ExternalLink className="w-3.5 h-3.5 ml-1 opacity-70 shrink-0" />
                            </a>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm italic text-muted-foreground">Belum ada dokumen dilampirkan.</p>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs px-2 gap-1 text-primary shrink-0"
                              onClick={() => {
                                setNewDocLink('');
                                setIsEditDocLinkOpen(true);
                              }}
                            >
                              <Plus className="w-3 h-3" /> Tambah Link
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {mySubmission.status === 'approved' && phases && phases.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Progres Tugas Akhir</CardTitle>
                      <CardDescription>Tahapan penyusunan tugas akhir yang harus Anda selesaikan.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <TATimeline phases={phases} currentPhaseId={mySubmission.current_phase_id} />
                      
                      <div className="mt-8">
                        <h3 className="font-semibold text-base mb-4 flex items-center">
                          <CheckCircle2 className="w-5 h-5 mr-2 text-primary" /> Sub-Target Anda
                        </h3>
                        {milestonesLoading ? (
                          <div className="text-center py-4 text-muted-foreground">Memuat sub-target...</div>
                        ) : !milestones || milestones.length === 0 ? (
                          <div className="text-center py-6 bg-muted/30 rounded-lg border border-dashed text-muted-foreground">
                            Belum ada sub-target yang diberikan oleh dosen pembimbing Anda.
                          </div>
                        ) : (
                          <div className="grid gap-3">
                            {milestones.map((m: any) => (
                              <div key={m.id} className="p-4 border rounded-lg bg-card shadow-sm flex items-start gap-4">
                                <div className="mt-1">
                                  {m.status === 'completed' ? (
                                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                                  ) : (
                                    <Clock className="w-5 h-5 text-amber-500" />
                                  )}
                                </div>
                                <div className="flex-1">
                                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2">
                                    <h4 className={`font-medium ${m.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                                      {m.title}
                                    </h4>
                                    {m.status === 'pending' ? (
                                      <Button 
                                        size="sm" 
                                        variant="outline" 
                                        className="shrink-0"
                                        onClick={() => {
                                          if(window.confirm('Tandai target ini sebagai selesai?')) {
                                            toggleMilestoneMutation.mutate({ id: m.id, status: 'completed' });
                                          }
                                        }}
                                        disabled={toggleMilestoneMutation.isPending}
                                      >
                                        <CheckCircle2 className="w-4 h-4 mr-2" /> Tandai Selesai
                                      </Button>
                                    ) : (
                                      <Button 
                                        size="sm" 
                                        variant="outline" 
                                        className="shrink-0 text-muted-foreground hover:text-destructive"
                                        onClick={() => {
                                          if(window.confirm('Batalkan status selesai pada target ini?')) {
                                            toggleMilestoneMutation.mutate({ id: m.id, status: 'pending' });
                                          }
                                        }}
                                        disabled={toggleMilestoneMutation.isPending}
                                      >
                                        <Undo2 className="w-4 h-4 mr-2" /> Batalkan Selesai
                                      </Button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2 text-xs text-muted-foreground">
                                    {m.phase && (
                                      <Badge variant="outline" className="text-[10px] h-5 px-1.5">{m.phase.name}</Badge>
                                    )}
                                    {m.target_date && (
                                      <div className="flex items-center text-red-500 font-medium">
                                        <Calendar className="w-3 h-3 mr-1" />
                                        Target: {new Date(m.target_date).toLocaleDateString('id-ID')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {mySubmission.status === 'approved' && (() => {
                  const approvalState = parseApprovalsFromComments(mySubmission.comments);
                  const kartuApproval = getDocApproval(approvalState, 'kartu_bimbingan_ta');
                  const isApprovalRequested = Boolean(kartuApproval.requested);
                  const adv1 = kartuApproval.signers?.advisor_1;
                  const adv2 = kartuApproval.signers?.advisor_2;
                  const kaprodi = kartuApproval.signers?.kaprodi;
                  const hasAdvisor2 = mySubmission.ta_advisors?.some((a: any) => a.role === 'Pembimbing 2' || a.role?.includes('2'));
                  const approvedLogsCount = consultationLogs?.filter((l: any) => l.status === 'approved').length || 0;
                  const hasAnyApprovalSigned = Boolean(adv1?.is_approved || adv2?.is_approved || kaprodi?.is_approved);

                  const proposalApproval = getDocApproval(approvalState, 'surat_pengesahan_proposal');
                  const isProposalRequested = Boolean(proposalApproval.requested);
                  const isProposalApproved = Boolean(proposalApproval.signers?.advisor_1?.is_approved);

                  const taApproval = getDocApproval(approvalState, 'surat_pengesahan_tugas_akhir');
                  const isTaRequested = Boolean(taApproval.requested);
                  const isTaApproved = Boolean(taApproval.signers?.advisor_1?.is_approved);

                  return (
                    <Card>
                      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
                        <div>
                          <CardTitle>Riwayat Bimbingan</CardTitle>
                          <CardDescription>Catat dan pantau histori konsultasi Anda dengan dosen pembimbing.</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => { setPrintTemplateCode('kartu_bimbingan_ta'); setIsPrintModalOpen(true); }}
                            className="gap-1.5"
                          >
                            <Printer className="w-4 h-4" /> Cetak Kartu Bimbingan
                          </Button>
                          <Button onClick={() => setIsAddLogOpen(true)} size="sm">
                            <Plus className="w-4 h-4 mr-2" /> Tambah Log
                          </Button>
                        </div>
                      </CardHeader>

                      <CardContent className="pt-6 space-y-6">
                        {/* Desktop Table View */}
                        <div className="rounded-md border hidden md:block overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Tanggal</TableHead>
                                <TableHead>Pembimbing</TableHead>
                                <TableHead>Pembahasan & Masalah</TableHead>
                                <TableHead>Solusi / Feedback Dosen</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {logsLoading ? (
                                <TableRow>
                                  <TableCell colSpan={6} className="text-center py-6">Memuat log...</TableCell>
                                </TableRow>
                              ) : !consultationLogs || consultationLogs.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                                    Belum ada log bimbingan yang tercatat.
                                  </TableCell>
                                </TableRow>
                              ) : (
                                consultationLogs.map((log: any) => (
                                  <TableRow key={log.id}>
                                    <TableCell className="whitespace-nowrap text-sm">
                                      {new Date(log.date).toLocaleDateString('id-ID')}
                                    </TableCell>
                                    <TableCell className="text-sm font-medium">
                                      {log.profiles?.full_name}
                                    </TableCell>
                                    <TableCell>
                                      <p className="text-sm line-clamp-3">{log.problem}</p>
                                    </TableCell>
                                    <TableCell>
                                      {log.solution ? (
                                        <p className="text-sm line-clamp-3 text-primary">{log.solution}</p>
                                      ) : (
                                        <span className="text-xs italic text-muted-foreground">Menunggu tanggapan</span>
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      <Badge variant={
                                        log.status === 'approved' ? 'default' :
                                        log.status === 'rejected' ? 'destructive' :
                                        log.status === 'revision' ? 'secondary' : 'outline'
                                      }>
                                        {log.status === 'approved' ? 'Disetujui' :
                                         log.status === 'rejected' ? 'Ditolak' :
                                         log.status === 'revision' ? 'Revisi' : 'Menunggu'}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Button 
                                        variant="outline" 
                                        size="sm" 
                                        onClick={() => openStudentLogResponse(log)}
                                        className="text-xs gap-1"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5" /> Respons
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))
                              )}
                            </TableBody>
                          </Table>
                        </div>

                        {/* Mobile Card View */}
                        <div className="md:hidden space-y-3">
                          {logsLoading ? (
                            <div className="text-center py-6 text-sm text-muted-foreground">Memuat log...</div>
                          ) : !consultationLogs || consultationLogs.length === 0 ? (
                            <div className="text-center py-6 text-sm text-muted-foreground border border-dashed rounded-lg">
                              Belum ada log bimbingan yang tercatat.
                            </div>
                          ) : (
                            consultationLogs.map((log: any) => (
                              <Card key={log.id} className="p-3.5 space-y-2 border shadow-2xs">
                                <div className="flex items-center justify-between gap-2 border-b pb-2">
                                  <span className="text-xs font-semibold flex items-center">
                                    <Calendar className="w-3.5 h-3.5 mr-1.5 text-primary" />
                                    {new Date(log.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </span>
                                  <Badge variant={
                                    log.status === 'approved' ? 'default' :
                                    log.status === 'rejected' ? 'destructive' :
                                    log.status === 'revision' ? 'secondary' : 'outline'
                                  } className="text-[11px] px-2 py-0.5">
                                    {log.status === 'approved' ? 'Disetujui' :
                                     log.status === 'rejected' ? 'Ditolak' :
                                     log.status === 'revision' ? 'Revisi' : 'Menunggu'}
                                  </Badge>
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground">Pembimbing:</span> {log.profiles?.full_name}
                                </div>
                                <div className="space-y-1 text-xs">
                                  <div>
                                    <span className="font-medium text-muted-foreground">Pembahasan & Masalah:</span>
                                    <p className="mt-0.5 text-foreground leading-relaxed">{log.problem}</p>
                                  </div>
                                  <div>
                                    <span className="font-medium text-muted-foreground">Solusi / Feedback Dosen:</span>
                                    {log.solution ? (
                                      <p className="mt-0.5 text-primary leading-relaxed">{log.solution}</p>
                                    ) : (
                                      <p className="mt-0.5 text-muted-foreground italic">Menunggu tanggapan</p>
                                    )}
                                  </div>
                                </div>

                                <Button 
                                  variant="outline" 
                                  size="sm" 
                                  className="w-full justify-center text-xs h-8 mt-1" 
                                  onClick={() => openStudentLogResponse(log)}
                                >
                                  <MessageSquare className="w-3.5 h-3.5 mr-1.5" /> {log.solution ? 'Edit Respons / Solusi' : 'Isi Respons / Solusi'}
                                </Button>
                              </Card>
                            ))
                          )}
                        </div>

                        {/* 3 Tombol Pengesahan Dokumen Tugas Akhir */}
                        <div className="pt-4 border-t flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
                          {/* 1. Pengesahan Proposal TA (Nota Dinas) */}
                          {isProposalApproved ? (
                            <Button
                              variant="default"
                              size="sm"
                              className="w-full sm:w-auto justify-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm h-9 px-3.5"
                              onClick={() => {
                                setPrintTemplateCode('surat_pengesahan_proposal');
                                setIsPrintModalOpen(true);
                              }}
                              title="Cetak Surat Pengesahan Proposal TA yang telah disahkan resmi oleh Dosen Pembimbing"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Cetak Pengesahan Proposal TA
                            </Button>
                          ) : isProposalRequested ? (
                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled
                                className="w-full sm:w-auto justify-center gap-1.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 h-9 px-3.5"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Pengesahan Proposal TA Diajukan
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full sm:w-auto justify-center h-9 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1"
                                disabled={cancelRequestApproval.isPending}
                                title="Tarik kembali permohonan pengesahan proposal TA"
                                onClick={() => {
                                  if (window.confirm('Tarik kembali permohonan pengesahan proposal TA?')) {
                                    cancelRequestApproval.mutate({
                                      submissionId: mySubmission.id,
                                      docCode: 'surat_pengesahan_proposal',
                                    });
                                  }
                                }}
                              >
                                <Undo2 className="w-3.5 h-3.5 mr-1" /> Tarik
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full sm:w-auto justify-center gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/5 h-9 px-3.5"
                              disabled={requestApproval.isPending}
                              onClick={() => {
                                if (window.confirm('Ajukan permohonan pengesahan Proposal TA (Nota Dinas) kepada Dosen Pembimbing? Setelah diajukan, Dosen Pembimbing dapat memeriksa dan memberikan pengesahan resmi.')) {
                                  requestApproval.mutate({
                                    submissionId: mySubmission.id,
                                    docCode: 'surat_pengesahan_proposal',
                                  });
                                }
                              }}
                              title="Ajukan permohonan pengesahan Proposal TA kepada Dosen Pembimbing"
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" /> Ajukan Pengesahan Proposal TA
                            </Button>
                          )}

                          {/* 2. Pengesahan Tugas Akhir (Nota Dinas) */}
                          {isTaApproved ? (
                            <Button
                              variant="default"
                              size="sm"
                              className="w-full sm:w-auto justify-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm h-9 px-3.5"
                              onClick={() => {
                                setPrintTemplateCode('surat_pengesahan_tugas_akhir');
                                setIsPrintModalOpen(true);
                              }}
                              title="Cetak Surat Pengesahan Tugas Akhir yang telah disahkan resmi oleh Dosen Pembimbing"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Cetak Pengesahan Tugas Akhir
                            </Button>
                          ) : isTaRequested ? (
                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled
                                className="w-full sm:w-auto justify-center gap-1.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 h-9 px-3.5"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Pengesahan Tugas Akhir Diajukan
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full sm:w-auto justify-center h-9 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1"
                                disabled={cancelRequestApproval.isPending}
                                title="Tarik kembali permohonan pengesahan Tugas Akhir"
                                onClick={() => {
                                  if (window.confirm('Tarik kembali permohonan pengesahan Tugas Akhir?')) {
                                    cancelRequestApproval.mutate({
                                      submissionId: mySubmission.id,
                                      docCode: 'surat_pengesahan_tugas_akhir',
                                    });
                                  }
                                }}
                              >
                                <Undo2 className="w-3.5 h-3.5 mr-1" /> Tarik
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full sm:w-auto justify-center gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/5 h-9 px-3.5"
                              disabled={requestApproval.isPending}
                              onClick={() => {
                                if (window.confirm('Ajukan permohonan pengesahan Tugas Akhir (Nota Dinas) kepada Dosen Pembimbing? Setelah diajukan, Dosen Pembimbing dapat memeriksa dan memberikan pengesahan resmi.')) {
                                  requestApproval.mutate({
                                    submissionId: mySubmission.id,
                                    docCode: 'surat_pengesahan_tugas_akhir',
                                  });
                                }
                              }}
                              title="Ajukan permohonan pengesahan Tugas Akhir kepada Dosen Pembimbing"
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" /> Ajukan Pengesahan Tugas Akhir
                            </Button>
                          )}

                          {/* 3. Ajukan Pengesahan Kartu Bimbingan TA */}
                          {!isApprovalRequested ? (
                            <Button
                              variant="default"
                              size="sm"
                              className="w-full sm:w-auto justify-center bg-amber-600 hover:bg-amber-700 text-white gap-1.5 shadow-sm text-xs h-9 px-3.5"
                              disabled={requestApproval.isPending}
                              onClick={() => {
                                if (approvedLogsCount === 0) {
                                  toast.error('Anda belum memiliki log bimbingan yang disetujui dosen. Lakukan bimbingan dan pastikan log telah disetujui oleh dosen pembimbing sebelum mengajukan pengesahan.');
                                  return;
                                }
                                if (window.confirm(`Ajukan permohonan pengesahan resmi kartu bimbingan (${approvedLogsCount} sesi bimbingan disetujui) kepada Dosen Pembimbing dan Ketua Program Studi?`)) {
                                  requestApproval.mutate(mySubmission.id);
                                }
                              }}
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" /> Ajukan Pengesahan Kartu Bimbingan TA
                            </Button>
                          ) : (
                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled
                                className="w-full sm:w-auto justify-center gap-1.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 h-9 px-3.5"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Pengajuan Kartu Bimbingan TA Terkirim
                              </Button>
                              {!hasAnyApprovalSigned && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="w-full sm:w-auto justify-center h-9 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1"
                                  disabled={cancelRequestApproval.isPending}
                                  title="Tarik kembali permohonan pengesahan"
                                  onClick={() => {
                                    if (window.confirm('Tarik kembali permohonan pengesahan? Anda dapat mengajukannya lagi setelah berkonsultasi.')) {
                                      cancelRequestApproval.mutate(mySubmission.id);
                                    }
                                  }}
                                >
                                  <Undo2 className="w-3.5 h-3.5 mr-1" /> Tarik
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}
              </div>
              );
              })()
            ) : (
              <Card className={generalErrors.length > 0 ? "opacity-50 pointer-events-none" : ""}>
                <CardHeader>
                  <CardTitle>{isCreatingNew ? 'Pengajuan Judul Baru' : 'Pengajuan Judul Tugas Akhir'}</CardTitle>
                  <CardDescription>Pilih jenis tugas akhir dan masukkan judul yang akan diajukan.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Jenis Tugas Akhir</Label>
                    <Select value={selectedType} onValueChange={setSelectedType} disabled={generalErrors.length > 0}>
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih Jenis..." />
                      </SelectTrigger>
                      <SelectContent>
                        {taTypes?.map((type: any) => (
                          <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {validationErrors.length > 0 && (
                    <Alert variant="destructive" className="mt-4">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Tidak Memenuhi Syarat Pengajuan {taTypes?.find((t:any) => t.id === selectedType)?.name}</AlertTitle>
                      <AlertDescription>
                        <ul className="list-disc list-inside mt-2">
                          {validationErrors.map((err, i) => <li key={i}>{err}</li>)}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-2">
                    <Label>Topik / Judul</Label>
                    <Textarea 
                      placeholder="Ketikkan judul tugas akhir Anda..." 
                      value={title} 
                      onChange={(e) => setTitle(e.target.value)}
                      className="min-h-[80px]"
                      disabled={validationErrors.length > 0 || generalErrors.length > 0}
                    />
                  </div>
                  
                  {taRequirements?.filter(r => (r.phase === 'umum' || r.phase === 'pengajuan_judul') && (r.is_general || r.type_id === selectedType) && r.req_type === 'document').map(req => (
                    <div className="space-y-2" key={req.id}>
                      <Label>{req.name} {req.is_required && <span className="text-destructive">*</span>}</Label>
                      <Input 
                        placeholder="Link Dokumen / Google Drive..." 
                        value={documentLink} 
                        onChange={(e) => setDocumentLink(e.target.value)}
                        disabled={validationErrors.length > 0 || generalErrors.length > 0}
                      />
                      <p className="text-xs text-muted-foreground">Pastikan link dapat diakses oleh publik atau Dosen/Admin.</p>
                    </div>
                  ))}

                  {taRequirements?.filter(r => (r.phase === 'umum' || r.phase === 'pengajuan_judul') && (r.is_general || r.type_id === selectedType) && r.req_type === 'document').length === 0 && (
                     <div className="space-y-2">
                       <Label>Link Dokumen Proposal (Google Drive, dll)</Label>
                       <Input 
                         placeholder="https://..." 
                         value={documentLink} 
                         onChange={(e) => setDocumentLink(e.target.value)}
                         disabled={validationErrors.length > 0 || generalErrors.length > 0}
                       />
                       <p className="text-xs text-muted-foreground">Pastikan link dapat diakses oleh publik atau Dosen/Admin.</p>
                     </div>
                  )}

                  <div className="space-y-2">
                    <Label>Catatan Tambahan (Opsional)</Label>
                    <Textarea 
                      placeholder="Pesan untuk Kaprodi..." 
                      value={comments} 
                      onChange={(e) => setComments(e.target.value)}
                      disabled={validationErrors.length > 0 || generalErrors.length > 0}
                    />
                  </div>
                </CardContent>
                <CardFooter className="flex gap-2">
                  {isCreatingNew && mySubmissions && mySubmissions.length > 0 && (
                    <Button variant="outline" onClick={() => {
                      setIsCreatingNew(false);
                      setEditSubmissionId(null);
                    }} className="w-full sm:w-auto">Batal</Button>
                  )}
                  <Button 
                    onClick={() => {
                      if (editSubmissionId) {
                        updateSubmissionMutation.mutate({ id: editSubmissionId });
                      } else {
                        submitMutation.mutate();
                      }
                    }} 
                    disabled={!selectedType || !title || !documentLink || submitMutation.isPending || updateSubmissionMutation.isPending || validationErrors.length > 0 || generalErrors.length > 0}
                    className="flex-1"
                  >
                    {submitMutation.isPending || updateSubmissionMutation.isPending ? 'Menyimpan...' : editSubmissionId ? 'Simpan Perubahan' : 'Kirim Pengajuan'}
                  </Button>
                </CardFooter>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="seminar">
            {renderSeminarContent('sempro')}
          </TabsContent>

          <TabsContent value="sidang">
            {renderSeminarContent('sidang')}
          </TabsContent>
        </Tabs>

        {/* Modal Perbaiki Pengajuan (Revisi) */}
        <Dialog open={isReviseOpen} onOpenChange={setIsReviseOpen}>
          <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="text-left pr-6">
              <DialogTitle>Perbaiki Pengajuan Judul</DialogTitle>
              <DialogDescription>Perbaiki judul atau perbarui link dokumen berdasarkan catatan yang diberikan.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2 min-w-0 w-full">
              <div className="space-y-2 min-w-0">
                <Label>Jenis Tugas Akhir</Label>
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih Jenis..." />
                  </SelectTrigger>
                  <SelectContent>
                    {taTypes?.map((type: any) => (
                      <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 min-w-0">
                <Label>Topik / Judul</Label>
                <Textarea 
                  value={title} 
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[80px] w-full min-w-0"
                />
              </div>
              <div className="space-y-2 min-w-0">
                <Label>Link Dokumen (Proposal/Draft)</Label>
                <Input 
                  type="text"
                  inputMode="url"
                  value={documentLink} 
                  onChange={(e) => setDocumentLink(e.target.value)}
                  className="w-full min-w-0"
                />
              </div>
              <div className="space-y-2 min-w-0">
                <Label>Pesan Balasan / Catatan</Label>
                <Textarea 
                  value={comments} 
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Ketik balasan Anda di sini..."
                  className="min-h-[60px] w-full min-w-0"
                />
              </div>
            </div>
            <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0 pt-2 w-full">
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setIsReviseOpen(false)}>Batal</Button>
              <Button 
                className="w-full sm:w-auto"
                onClick={() => reviseMutation.mutate()} 
                disabled={reviseMutation.isPending || !title.trim() || !documentLink.trim()}
              >
                {reviseMutation.isPending ? 'Menyimpan...' : <><Save className="w-4 h-4 mr-2 shrink-0" /> Kirim Perbaikan</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal Tambah Log Bimbingan */}
        <Dialog open={isAddLogOpen} onOpenChange={setIsAddLogOpen}>
          <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="text-left pr-6">
              <DialogTitle>Tambah Log Bimbingan</DialogTitle>
              <DialogDescription>Catat hasil konsultasi dengan dosen pembimbing Anda.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2 min-w-0 w-full">
              <div className="space-y-2 min-w-0">
                <Label>Tanggal Konsultasi</Label>
                <Input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} className="w-full" />
              </div>
              <div className="space-y-2 min-w-0">
                <Label>Dosen Pembimbing</Label>
                <Select value={logDosenId} onValueChange={setLogDosenId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih dosen..." />
                  </SelectTrigger>
                  <SelectContent>
                    {mySubmission?.ta_advisors?.map((adv: any) => (
                      <SelectItem key={adv.profiles.id} value={adv.profiles.id}>
                        {adv.profiles.full_name} ({adv.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 min-w-0">
                <Label>Laporan Kemajuan / Pertanyaan</Label>
                <Textarea 
                  placeholder="Apa saja yang dibahas pada pertemuan ini?"
                  value={logProblem}
                  onChange={(e) => setLogProblem(e.target.value)}
                  className="min-h-[80px] w-full min-w-0"
                />
              </div>
              <div className="space-y-2 min-w-0">
                <div className="flex items-center justify-between">
                  <Label>Arahan / Tanggapan Dosen (Solusi) <span className="text-xs font-normal text-muted-foreground">(Opsional)</span></Label>
                </div>
                <Textarea 
                  placeholder="Tuliskan arahan, revisi, atau solusi dari dosen jika sesi konsultasi sudah berlangsung..."
                  value={logSolution}
                  onChange={(e) => setLogSolution(e.target.value)}
                  className="min-h-[80px] w-full min-w-0"
                />
                <p className="text-[11px] text-muted-foreground italic">
                  * Catatan: Status validasi resmi tetap ditentukan oleh dosen pembimbing.
                </p>
              </div>
            </div>
            <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0 pt-2 w-full">
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setIsAddLogOpen(false)}>Batal</Button>
              <Button 
                className="w-full sm:w-auto"
                onClick={() => addLogMutation.mutate()} 
                disabled={addLogMutation.isPending || !logDosenId || !logProblem.trim()}
              >
                {addLogMutation.isPending ? 'Menyimpan...' : <><Save className="w-4 h-4 mr-2 shrink-0" /> Simpan Log</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal Respons Log Bimbingan oleh Mahasiswa */}
        <Dialog open={!!editingLog} onOpenChange={(open) => !open && setEditingLog(null)}>
          <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="text-left pr-6">
              <DialogTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-primary shrink-0" />
                <span>Respons & Solusi Bimbingan</span>
              </DialogTitle>
              <DialogDescription>
                Catat arahan, revisi, atau solusi yang diberikan dosen saat sesi bimbingan.
              </DialogDescription>
            </DialogHeader>

            {editingLog && (
              <div className="space-y-4 py-2 text-sm min-w-0 w-full">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg border text-xs">
                  <div>
                    <span className="text-muted-foreground block">Tanggal Konsultasi:</span>
                    <span className="font-semibold text-foreground flex items-center mt-0.5">
                      <Calendar className="w-3 h-3 mr-1 text-primary shrink-0" />
                      {new Date(editingLog.date).toLocaleDateString('id-ID')}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-muted-foreground block">Dosen Pembimbing:</span>
                    <span className="font-semibold text-foreground mt-0.5 block truncate">
                      {editingLog.profiles?.full_name}
                    </span>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">Status Validasi Dosen:</span>
                    <Badge variant={
                      editingLog.status === 'approved' ? 'default' :
                      editingLog.status === 'rejected' ? 'destructive' :
                      editingLog.status === 'revision' ? 'secondary' : 'outline'
                    } className="text-[11px]">
                      {editingLog.status === 'approved' ? 'Disetujui' :
                       editingLog.status === 'rejected' ? 'Ditolak' :
                       editingLog.status === 'revision' ? 'Revisi' : 'Menunggu Validasi'}
                    </Badge>
                  </div>
                </div>

                <div className="min-w-0">
                  <Label className="text-xs text-muted-foreground">Laporan Kemajuan / Pembahasan Anda:</Label>
                  <p className="mt-1 p-2.5 bg-muted/20 border rounded-md text-xs leading-relaxed max-h-24 overflow-y-auto whitespace-pre-wrap break-words">
                    {editingLog.problem}
                  </p>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <Label className="font-medium text-xs">Arahan / Tanggapan Dosen (Solusi)</Label>
                    <span className="text-[10px] text-muted-foreground">Dapat diisi mahasiswa / dosen</span>
                  </div>
                  <Textarea
                    placeholder="Tuliskan arahan, feedback, revisi, atau solusi yang disampaikan dosen pembimbing..."
                    value={editSolution}
                    onChange={(e) => setEditSolution(e.target.value)}
                    className="min-h-[110px] text-sm w-full min-w-0"
                  />
                  <p className="text-[11px] text-muted-foreground italic">
                    * Catatan: Status validasi resmi (Disetujui/Revisi/Ditolak) hanya dapat ditentukan oleh dosen pembimbing.
                  </p>
                </div>
              </div>
            )}

            <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0 pt-2 w-full">
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setEditingLog(null)}>
                Batal
              </Button>
              <Button 
                size="sm" 
                className="w-full sm:w-auto"
                onClick={() => updateLogResponseMutation.mutate()} 
                disabled={updateLogResponseMutation.isPending}
              >
                <Save className="w-4 h-4 mr-1.5 shrink-0" />
                {updateLogResponseMutation.isPending ? 'Menyimpan...' : 'Simpan Respons'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal Hapus Pengajuan */}
        <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Hapus Pengajuan?</AlertDialogTitle>
              <AlertDialogDescription>
                {(() => {
                  const targetSub = mySubmissions?.find((s: any) => s.id === deleteId);
                  if (targetSub?.status === 'approved') {
                    return (
                      <span className="text-destructive font-medium block">
                        ⚠️ Perhatian: Judul ini telah Disetujui. Menghapus judul ini akan membatalkan penugasan dosen pembimbing dan menghapus seluruh riwayat log bimbingan yang telah dicatat. Apakah Anda yakin ingin menghapus judul ini?
                      </span>
                    );
                  }
                  return 'Apakah Anda yakin ingin menghapus pengajuan tugas akhir ini? Tindakan ini tidak dapat dibatalkan.';
                })()}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction 
                onClick={() => deleteId && deleteSubmissionMutation.mutate(deleteId)}
                disabled={deleteSubmissionMutation.isPending}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteSubmissionMutation.isPending ? 'Menghapus...' : 'Hapus'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Modal Ubah Link Dokumen Proposal */}
        <Dialog open={isEditDocLinkOpen} onOpenChange={setIsEditDocLinkOpen}>
          <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="text-left pr-6">
              <DialogTitle className="flex items-center gap-2 text-base">
                <FileText className="w-5 h-5 text-primary shrink-0" />
                <span>Ubah Link Dokumen Proposal</span>
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Masukkan tautan dokumen proposal tugas akhir Anda (Google Drive, OneDrive, atau cloud storage lainnya). Pastikan hak akses tautan dapat dibuka oleh Dosen Pembimbing.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newDocLink.trim() && !updateDocLinkMutation.isPending) {
                  updateDocLinkMutation.mutate(newDocLink.trim());
                }
              }}
              className="space-y-4 min-w-0 w-full"
            >
              <div className="space-y-3 py-1 min-w-0 w-full">
                <div className="space-y-1.5 min-w-0 w-full">
                  <Label htmlFor="doc-link-url" className="text-xs font-medium block">
                    Link Dokumen Proposal
                  </Label>
                  <Input
                    id="doc-link-url"
                    type="text"
                    inputMode="url"
                    placeholder="https://drive.google.com/..."
                    value={newDocLink}
                    onChange={(e) => setNewDocLink(e.target.value)}
                    className="w-full min-w-0 text-sm"
                    autoFocus
                  />
                </div>
                {mySubmission?.document_link && (
                  <div className="text-xs text-muted-foreground bg-muted/50 p-2.5 sm:p-3 rounded-md border min-w-0 w-full overflow-hidden">
                    <span className="font-semibold block text-[11px] text-foreground mb-1">
                      Tautan Saat Ini:
                    </span>
                    <a
                      href={mySubmission.document_link.startsWith('http') ? mySubmission.document_link : `https://${mySubmission.document_link}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline block break-all leading-relaxed"
                    >
                      {mySubmission.document_link}
                    </a>
                  </div>
                )}
              </div>
              <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:space-x-0 pt-1 min-w-0 w-full">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => setIsEditDocLinkOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={updateDocLinkMutation.isPending || !newDocLink.trim()}
                  className="gap-1.5 w-full sm:w-auto"
                >
                  {updateDocLinkMutation.isPending ? 'Menyimpan...' : (
                    <>
                      <Save className="w-3.5 h-3.5 shrink-0" /> Simpan Perubahan
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal Ajukan Revisi Judul Tugas Akhir (untuk Judul Disetujui) */}
        <Dialog
          open={!!titleRevisionTarget}
          onOpenChange={(open) => {
            if (!open) {
              setTitleRevisionTarget(null);
              setRevisedTitleInput('');
              setRevisedTitleReason('');
            }
          }}
        >
          <DialogContent className="w-[calc(100vw-1rem)] sm:w-[96vw] md:w-[94vw] max-w-4xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader className="text-left pr-6">
              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
                <RefreshCw className="w-5 h-5 text-primary shrink-0" />
                <span>Ajukan Revisi Judul Tugas Akhir</span>
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                Usulkan perubahan judul tugas akhir yang sudah disetujui. Judul baru akan berlaku resmi setelah disetujui ulang oleh Admin atau Sub-Admin.
              </DialogDescription>
            </DialogHeader>

            {titleRevisionTarget && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!requestTitleRevisionMutation.isPending) {
                    requestTitleRevisionMutation.mutate();
                  }
                }}
                className="space-y-4 py-2"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Judul Resmi Saat Ini (Disetujui)</Label>
                  <div className="p-3 rounded-md border bg-muted/40 text-xs sm:text-sm font-medium break-words">
                    {titleRevisionTarget.title}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="revised-ta-title" className="text-xs sm:text-sm font-semibold">
                    Usulan Judul Baru <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="revised-ta-title"
                    value={revisedTitleInput}
                    onChange={(e) => setRevisedTitleInput(e.target.value)}
                    placeholder="Tuliskan rumusan judul tugas akhir baru yang diusulkan..."
                    className="min-h-[90px] text-sm"
                    autoFocus
                  />
                  {revisedTitleInput.trim() && revisedTitleInput.trim() === String(titleRevisionTarget.title || '').trim() && (
                    <p className="text-xs text-amber-600">
                      Judul baru harus berbeda dari judul resmi saat ini.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="revised-ta-reason" className="text-xs sm:text-sm font-medium">
                    Alasan / Keterangan Revisi Judul <span className="text-xs font-normal text-muted-foreground">(Opsional)</span>
                  </Label>
                  <Textarea
                    id="revised-ta-reason"
                    value={revisedTitleReason}
                    onChange={(e) => setRevisedTitleReason(e.target.value)}
                    placeholder="Contoh: Penyesuaian judul berdasarkan hasil Seminar Proposal dan arahan dosen pembimbing..."
                    className="min-h-[70px] text-sm"
                  />
                </div>

                <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() => setTitleRevisionTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    className="w-full sm:w-auto gap-1.5"
                    disabled={
                      requestTitleRevisionMutation.isPending ||
                      !revisedTitleInput.trim() ||
                      revisedTitleInput.trim() === String(titleRevisionTarget.title || '').trim()
                    }
                  >
                    <Save className="w-4 h-4 shrink-0" />
                    {requestTitleRevisionMutation.isPending ? 'Mengirim...' : 'Kirim Usulan Revisi Judul'}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal Cetak Dokumen Tugas Akhir */}
        {mySubmission && (
          <KartuBimbinganViewerModal
            open={isPrintModalOpen}
            onOpenChange={setIsPrintModalOpen}
            submission={mySubmission}
            consultationLogs={consultationLogs || []}
            studentProfile={profile}
            templateCode={printTemplateCode}
          />
        )}

        {/* Modal Cetak Dokumen Seminar / Sidang */}
        {selectedSeminarForDoc && (
          <SeminarDocumentViewerModal
            open={isSeminarDocModalOpen}
            onOpenChange={setIsSeminarDocModalOpen}
            seminar={selectedSeminarForDoc}
            initialDocType={seminarDocInitialType}
          />
        )}

      </div>
    </Layout>
  );
}
