import React, { useState, useEffect, useRef } from 'react';
import {
  useDocumentTemplatesConfig,
  SingleDocumentTemplate,
  defaultDocumentTemplates,
  DocumentTableColumnConfig,
  defaultStudentBioFields,
  DocumentStudentBioFieldConfig,
  DocumentQrPosition,
  DocumentQrVerifyFieldsConfig,
  DocumentQrCustomFieldConfig,
  QR_VERIFY_FIELD_DEFINITIONS,
  isDocumentQrEnabled,
  resolveEffectiveQrVerifyFields,
} from '@/lib/documentTemplateTypes';
import {
  DOCUMENT_DATA_SOURCE_MODULES,
  getAllDataSourceModules,
  getDataSourceModuleById,
  interpolateVariables,
  getDummyContextForModule,
  getDummyValueForColumn,
} from '@/lib/documentDataSources';
import {
  useDocumentSettings,
  getEffectiveDocumentMargins,
  getEffectiveHeaderBannerConfig,
  getEffectiveFooterBannerConfig,
} from '@/lib/documentSettings';
import { UniversalDocumentContainer } from '@/components/document/UniversalDocumentContainer';
import { printElementById } from '@/lib/printUtils';
import DOMPurify from 'dompurify';
import { DocumentRichTextEditor, DatabaseVariable } from './DocumentRichTextEditor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import {
  FileText,
  Sliders,
  Save,
  RotateCcw,
  CheckCircle2,
  Table as TableIcon,
  HelpCircle,
  Eye,
  Info,
  Plus,
  Trash2,
  AlertTriangle,
  Database,
  Layers,
  Send,
  Printer,
  Sparkles,
  ChevronDown,
  CheckSquare,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  LayoutTemplate,
  PlusCircle,
  Tag,
  QrCode,
} from 'lucide-react';

export function DocumentTemplateCustomizer() {
  const { templatesMap, updateSingleTemplate, createNewTemplate, deleteTemplate, isUpdating } = useDocumentTemplatesConfig();
  const { settings: docSettings } = useDocumentSettings();

  const availableCodes = Object.keys(templatesMap);
  const initialCode = templatesMap['kartu_bimbingan_ta']
    ? 'kartu_bimbingan_ta'
    : availableCodes[0] || 'surat_pengesahan_proposal';

  const [selectedDocCode, setSelectedDocCode] = useState<string>(initialCode);
  const [currentTemplate, setCurrentTemplate] = useState<SingleDocumentTemplate>(
    templatesMap[initialCode] || defaultDocumentTemplates[initialCode] || defaultDocumentTemplates.kartu_bimbingan_ta
  );

  // New Document Dialog State
  const [newDocModalOpen, setNewDocModalOpen] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocCode, setNewDocCode] = useState('');
  const [newDocModule, setNewDocModule] = useState('tugas_akhir');
  const [newDocRole, setNewDocRole] = useState<string>('kartu_bimbingan_ta');

  // Textarea Cursor Ref for Variable Inserter
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Form State for Adding New Table Column
  const [selectedFieldForNewCol, setSelectedFieldForNewCol] = useState<string>('');
  const [newColumnLabel, setNewColumnLabel] = useState<string>('');

  // Form State for Adding New Student Bio Item from Database
  const [selectedBioKey, setSelectedBioKey] = useState<string>('');
  const [newBioLabel, setNewBioLabel] = useState<string>('');

  // Form State for Adding Custom QR Verification Fields per Document
  const [selectedQrVarKey, setSelectedQrVarKey] = useState<string>('');
  const [newQrFieldLabel, setNewQrFieldLabel] = useState<string>('');
  const [newQrFieldValue, setNewQrFieldValue] = useState<string>('');

  // Input for adding Carbon Copy (Tembusan)
  const [newCopyItem, setNewCopyItem] = useState('');

  // Dialog State for Delete Confirmation
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // State for Full Preview Modal & Isolated Test Print
  const [showFullPreviewModal, setShowFullPreviewModal] = useState<boolean>(false);

  // Sync state when selected document or templateMap changes
  useEffect(() => {
    if (templatesMap[selectedDocCode]) {
      setCurrentTemplate(templatesMap[selectedDocCode]);
    } else {
      const available = Object.keys(templatesMap);
      if (available.length > 0) {
        const nextCode = available[0];
        setSelectedDocCode(nextCode);
        if (templatesMap[nextCode]) {
          setCurrentTemplate(templatesMap[nextCode]);
        }
      }
    }
  }, [selectedDocCode, templatesMap]);

  const handleDocCodeChange = (code: string) => {
    setSelectedDocCode(code);
    if (templatesMap[code]) {
      setCurrentTemplate(templatesMap[code]);
    }
  };

  const updateTemplateField = <K extends keyof SingleDocumentTemplate>(key: K, value: SingleDocumentTemplate[K]) => {
    setCurrentTemplate((prev) => ({ ...prev, [key]: value }));
  };

  // Content mode handler ('all' | 'text_only' | 'table_only')
  const handleContentModeChange = (mode: 'all' | 'text_only' | 'table_only') => {
    setCurrentTemplate((prev) => ({
      ...prev,
      content_mode: mode,
      body_text_enabled: mode === 'all' || mode === 'text_only',
      table_enabled: mode === 'all' || mode === 'table_only',
    }));
  };

  // Student Bio Field Handlers (Pilih & Tambah dari Database)
  const handleSelectBioKey = (key: string) => {
    setSelectedBioKey(key);
    const found = activeModule.textVariables.find((v) => v.key === key);
    if (found) {
      setNewBioLabel(found.label);
    }
  };

  const handleAddBioField = () => {
    if (!selectedBioKey) {
      toast.error('Pilih data dari database terlebih dahulu.');
      return;
    }
    if (!newBioLabel.trim()) {
      toast.error('Masukkan label judul biodata.');
      return;
    }

    const currentList = currentTemplate.student_bio_fields || defaultStudentBioFields;
    if (currentList.some((f) => f.key === selectedBioKey)) {
      toast.warning('Data ini sudah ada dalam kotak biodata.');
      return;
    }

    const newField: DocumentStudentBioFieldConfig = {
      key: selectedBioKey,
      label: newBioLabel.trim(),
    };

    updateTemplateField('student_bio_fields', [...currentList, newField]);
    setSelectedBioKey('');
    setNewBioLabel('');
    toast.success(`Item "${newField.label}" berhasil ditambahkan ke biodata!`);
  };

  const handleUpdateBioLabel = (index: number, newLabel: string) => {
    const currentList = [...(currentTemplate.student_bio_fields || defaultStudentBioFields)];
    currentList[index] = { ...currentList[index], label: newLabel };
    updateTemplateField('student_bio_fields', currentList);
  };

  const handleRemoveBioField = (index: number) => {
    const currentList = [...(currentTemplate.student_bio_fields || defaultStudentBioFields)];
    if (currentList.length <= 1) {
      toast.warning('Kotak biodata minimal harus memiliki 1 data.');
      return;
    }
    const removedItem = currentList[index];
    currentList.splice(index, 1);
    updateTemplateField('student_bio_fields', currentList);
    toast.info(`Biodata "${removedItem?.label || 'Item'}" dihapus.`);
  };

  // Handlers Pengaturan Barcode / QR Verifikasi per Dokumen
  const handleToggleQrVerifyField = (fieldKey: keyof DocumentQrVerifyFieldsConfig, checked: boolean) => {
    const currentFields = currentTemplate.qr_verify_fields || {};
    updateTemplateField('qr_verify_fields', {
      ...currentFields,
      [fieldKey]: checked,
    });
  };

  const handleSelectQrVarKey = (key: string) => {
    setSelectedQrVarKey(key);
    const found = activeModule.textVariables.find((v) => v.key === key);
    if (found) {
      setNewQrFieldLabel(found.label);
      setNewQrFieldValue(`{{${found.key}}}`);
    }
  };

  const handleAddQrCustomField = () => {
    const label = newQrFieldLabel.trim();
    const valTpl = newQrFieldValue.trim();
    if (!label || !valTpl) {
      toast.error('Isi label informasi dan sumber data / teks barcode.');
      return;
    }
    const currentList = currentTemplate.qr_custom_fields || [];
    if (currentList.length >= 6) {
      toast.warning('Maksimal 6 informasi tambahan agar kotak QR Code tetap ringkas & mudah dipindai.');
      return;
    }
    const newItem: DocumentQrCustomFieldConfig = {
      id: `qrf_${Date.now()}`,
      label,
      value_template: valTpl,
    };
    updateTemplateField('qr_custom_fields', [...currentList, newItem]);
    setSelectedQrVarKey('');
    setNewQrFieldLabel('');
    setNewQrFieldValue('');
    toast.success(`Info barcode "${label}" ditambahkan.`);
  };

  const handleUpdateQrCustomField = (idx: number, patch: Partial<DocumentQrCustomFieldConfig>) => {
    const currentList = [...(currentTemplate.qr_custom_fields || [])];
    currentList[idx] = { ...currentList[idx], ...patch };
    updateTemplateField('qr_custom_fields', currentList);
  };

  const handleRemoveQrCustomField = (idx: number) => {
    const currentList = [...(currentTemplate.qr_custom_fields || [])];
    currentList.splice(idx, 1);
    updateTemplateField('qr_custom_fields', currentList);
  };

  if (!currentTemplate) {
    return (
      <div className="p-8 text-center text-muted-foreground text-xs">
        Memuat data template dokumen...
      </div>
    );
  }

  // Resolusi margin efektif dokumen (mengakomodasi tanpa kop surat vs dengan kop surat vs kustom template)
  const {
    isUsingKop,
    marginTop: effectiveMarginTop,
    marginBottom: effectiveMarginBottom,
    marginLeft: effectiveMarginLeft,
    marginRight: effectiveMarginRight,
  } = getEffectiveDocumentMargins(currentTemplate, docSettings);

  // Active module definition
  const activeModule = getDataSourceModuleById(currentTemplate?.data_source_module || 'tugas_akhir');
  const allModules = getAllDataSourceModules();

  // Daftar variabel database gabungan (modul aktif + variabel global institusi)
  const combinedVariables: DatabaseVariable[] = [
    ...activeModule.textVariables,
    { key: 'kota_institusi', label: 'Kota Institusi', category: 'institusi', exampleValue: docSettings?.default_city || 'Yogyakarta' },
    { key: 'tanggal_cetak', label: 'Tanggal Cetak Hari Ini', category: 'institusi', exampleValue: '24 Oktober 2026' },
    { key: 'nama_kampus', label: 'Nama Universitas / Institut', category: 'institusi', exampleValue: docSettings?.institution_line_2 || 'STITMA' },
    { key: 'fakultas', label: 'Nama Fakultas', category: 'institusi', exampleValue: docSettings?.faculty_name || 'Fakultas Tarbiyah' },
    { key: 'nama_kaprodi', label: 'Nama Kaprodi', category: 'institusi', exampleValue: docSettings?.kaprodi_name || 'Dr. M. Ridwan, M.Pd.I' },
    { key: 'nidn_kaprodi', label: 'NIDN Kaprodi', category: 'institusi', exampleValue: docSettings?.kaprodi_nidn || '0711037502' },
    { key: 'nama_dekan', label: 'Nama Dekan', category: 'institusi', exampleValue: docSettings?.dekan_name || 'Dr. H. Ahmad Hidayat, M.A.' },
    { key: 'nidn_dekan', label: 'NIDN Dekan', category: 'institusi', exampleValue: docSettings?.dekan_nidn || '0712057801' },
  ];

  // Variable Inserter Handler: Inserts {{variable}} at cursor position in Textarea
  const handleInsertVariable = (varKey: string) => {
    const tag = `{{${varKey}}}`;
    const textarea = textareaRef.current;
    if (!textarea) {
      const current = currentTemplate.body_text_template || '';
      updateTemplateField('body_text_template', current ? `${current} ${tag}` : tag);
      toast.success(`Variabel ${tag} berhasil disisipkan`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const oldText = currentTemplate.body_text_template || '';
    const newText = oldText.substring(0, start) + tag + oldText.substring(end);
    
    updateTemplateField('body_text_template', newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tag.length, start + tag.length);
    }, 50);

    toast.success(`Variabel ${tag} berhasil disisipkan`);
  };

  // Table Column Handlers
  const updateColumnLabel = (columnId: string, label: string) => {
    setCurrentTemplate((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => (col.id === columnId ? { ...col, label } : col)),
    }));
  };

  // Remove Column handler: replaces switch toggle so any column in list is guaranteed to appear
  const removeColumn = (columnId: string) => {
    if (currentTemplate.columns.length <= 1) {
      toast.warning('Tabel minimal harus memiliki 1 kolom.');
      return;
    }
    const colToDelete = currentTemplate.columns.find((c) => c.id === columnId);
    updateTemplateField(
      'columns',
      currentTemplate.columns.filter((c) => c.id !== columnId)
    );
    toast.info(`Kolom "${colToDelete?.label || columnId}" dihapus dari dokumen`);
  };

  // Handle selecting field from database dropdown
  const handleSelectFieldForNewCol = (fieldId: string) => {
    setSelectedFieldForNewCol(fieldId);
    if (fieldId === 'custom_blank') {
      setNewColumnLabel('Keterangan');
    } else {
      const availableCols = activeModule.tableDatasets[0]?.availableColumns || [];
      const found = availableCols.find((c) => c.id === fieldId);
      if (found) {
        setNewColumnLabel(found.label);
      }
    }
  };

  // Add new column with database field binding
  const handleAddColumn = () => {
    if (!newColumnLabel.trim()) {
      toast.error('Masukkan nama label judul kolom.');
      return;
    }

    const fieldId = selectedFieldForNewCol || 'custom_blank';
    // If id already exists, make unique
    const uniqueId = currentTemplate.columns.some((c) => c.id === fieldId)
      ? `${fieldId}_${Date.now()}`
      : fieldId;

    const newCol: DocumentTableColumnConfig = {
      id: uniqueId,
      label: newColumnLabel.trim(),
      enabled: true,
      is_custom: fieldId === 'custom_blank' || fieldId.startsWith('custom_'),
    };

    updateTemplateField('columns', [...(currentTemplate.columns || []), newCol]);
    setNewColumnLabel('');
    setSelectedFieldForNewCol('');
    toast.success(`Kolom "${newCol.label}" berhasil ditambahkan ke tabel!`);
  };

  // Signer Handlers
  const addSigner = () => {
    const newId = `signer_${Date.now()}`;
    const newSigners = [
      ...currentTemplate.signatures,
      {
        id: newId,
        role_label: 'Pejabat Penandatangan',
        enabled: true,
        use_digital_signature: false,
        signer_status: 'mengetahui' as const,
        custom_name: '',
        custom_id_number: '',
      },
    ];
    updateTemplateField('signatures', newSigners);
    toast.success('Penandatangan baru ditambahkan');
  };

  const removeSigner = (sigId: string) => {
    if (currentTemplate.signatures.length <= 1) {
      toast.warning('Minimal harus ada 1 penandatangan.');
      return;
    }
    const filtered = currentTemplate.signatures.filter((s) => s.id !== sigId);
    updateTemplateField('signatures', filtered);
  };

  const updateSignerField = (sigId: string, field: string, value: any) => {
    setCurrentTemplate((prev) => ({
      ...prev,
      signatures: prev.signatures.map((s) => (s.id === sigId ? { ...s, [field]: value } : s)),
    }));
  };

  const handleRoleTypeChange = (sigId: string, roleType: string) => {
    let defaultLabel = '';
    let defaultStatus: 'mengetahui' | 'menyetujui' | 'pemohon' = 'mengetahui';

    if (roleType === 'kaprodi') {
      defaultLabel = 'Ketua Program Studi';
      defaultStatus = 'mengetahui';
    } else if (roleType === 'dekan') {
      defaultLabel = 'Dekan Fakultas';
      defaultStatus = 'mengetahui';
    } else if (roleType === 'advisor_1') {
      defaultLabel = 'Dosen Pembimbing I';
      defaultStatus = 'mengetahui';
    } else if (roleType === 'advisor_2') {
      defaultLabel = 'Dosen Pembimbing II';
      defaultStatus = 'mengetahui';
    } else if (roleType === 'dpa') {
      defaultLabel = 'Dosen Pembimbing Akademik';
      defaultStatus = 'menyetujui';
    } else if (roleType === 'student') {
      defaultLabel = 'Mahasiswa Pemohon';
      defaultStatus = 'pemohon';
    }

    setCurrentTemplate((prev) => ({
      ...prev,
      signatures: prev.signatures.map((s) => {
        if (s.id !== sigId) return s;
        return {
          ...s,
          role_type: roleType as any,
          role_label: defaultLabel || s.role_label,
          signer_status: defaultStatus || s.signer_status,
          id: roleType === 'kaprodi' ? 'kaprodi' : roleType === 'dekan' ? 'dekan' : s.id,
        };
      }),
    }));
  };

  // Carbon Copy (Tembusan) Handlers
  const addCopyItem = () => {
    if (!newCopyItem.trim()) return;
    const list = currentTemplate.copies_list || [];
    updateTemplateField('copies_list', [...list, newCopyItem.trim()]);
    setNewCopyItem('');
    toast.success('Tembusan ditambahkan');
  };

  const removeCopyItem = (index: number) => {
    const list = [...(currentTemplate.copies_list || [])];
    list.splice(index, 1);
    updateTemplateField('copies_list', list);
  };

  // Placement Handlers
  const togglePlacement = (placementId: string) => {
    const current = currentTemplate.placement_targets || [];
    if (current.includes(placementId)) {
      updateTemplateField('placement_targets', current.filter((id) => id !== placementId));
    } else {
      updateTemplateField('placement_targets', [...current, placementId]);
    }
  };

  // Create New Document Handler
  const handleCreateDocument = () => {
    const cleanName = newDocName.trim();
    const cleanCode = newDocCode.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');

    if (!cleanName || !cleanCode) {
      toast.error('Nama dan kode dokumen wajib diisi.');
      return;
    }

    // 1. Cek bentrok dengan kode dokumen aktif
    if (templatesMap[cleanCode]) {
      toast.error(`Kode dokumen "${cleanCode}" sudah digunakan oleh format "${templatesMap[cleanCode].name}". Harap gunakan kode unik lain.`);
      return;
    }

    // 2. Cek bentrok dengan reserved alias sistem
    if (cleanCode === 'kartu_bimbingan_tugas_akhir' || cleanCode === 'kartu_bimbingan_ta') {
      toast.error('Kode ini merupakan kode cadangan sistem untuk Kartu Bimbingan Tugas Akhir. Silakan gunakan kode lain.');
      return;
    }

    // 3. Cek bentrok dengan nama dokumen yang sama persis
    const duplicateName = Object.values(templatesMap).find(
      (t) => t.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateName) {
      toast.error(`Format dokumen dengan nama "${cleanName}" sudah ada (${duplicateName.code}). Harap gunakan nama yang berbeda.`);
      return;
    }

    const modDef = getDataSourceModuleById(newDocModule);
    const newTemplate: SingleDocumentTemplate = {
      code: cleanCode,
      name: newDocName.trim(),
      orientation: 'portrait',
      data_source_module: newDocModule,
      document_title: newDocName.toUpperCase(),
      document_subtitle: `PROGRAM STUDI ${docSettings.program_name || 'PENDIDIKAN BAHASA ARAB'}`,
      show_kop: true,
      show_footer: true,
      show_student_info: true,
      show_qr_code: true,
      qr_position: 'inherit',
      qr_verify_mode: 'global',
      content_mode: 'all',
      body_text_enabled: true,
      body_text_template: 'Dengan ini menerangkan bahwa mahasiswa {{nama_mahasiswa}} (NIM: {{nim}}) adalah mahasiswa aktif pada Program Studi {{program_studi}}...',
      table_enabled: modDef.tableDatasets.length > 0,
      table_dataset_id: modDef.tableDatasets[0]?.datasetId || '',
      columns: modDef.tableDatasets[0]?.availableColumns.map((c) => ({
        id: c.id,
        label: c.label,
        enabled: true,
      })) || [],
      rules_note_enabled: false,
      rules_note_title: 'Catatan / Ketentuan:',
      rules_note_text: '1. Dokumen ini sah dan diakui dalam lingkup akademik perguruan tinggi.',
      signatures: [
        { id: 'pemohon', role_label: 'Mahasiswa Pemohon', enabled: true, use_digital_signature: false, signer_status: 'pemohon' },
        { id: 'kaprodi', role_label: 'Ketua Program Studi', enabled: true, use_digital_signature: true, signer_status: 'mengetahui' },
      ],
      copies_enabled: false,
      copies_list: ['Ketua Program Studi', 'Arsip BAAK'],
      placement_targets: [modDef.placements[0]?.id].filter(Boolean),
    };

    createNewTemplate(cleanCode, newTemplate);
    setSelectedDocCode(cleanCode);
    setNewDocModalOpen(false);
    setNewDocName('');
    setNewDocCode('');
    toast.success(`Dokumen "${newDocName}" berhasil dibuat!`);
  };

  // Delete Document Handler
  const handleDeleteDocument = () => {
    const remainingCodes = Object.keys(templatesMap).filter((c) => c !== selectedDocCode);
    if (remainingCodes.length === 0) {
      toast.warning('Minimal harus tersisa 1 template dokumen.');
      return;
    }
    const deletedName = currentTemplate.name;
    const nextCode = remainingCodes[0];
    deleteTemplate(selectedDocCode);
    setSelectedDocCode(nextCode);
    if (templatesMap[nextCode]) {
      setCurrentTemplate(templatesMap[nextCode]);
    }
    setDeleteDialogOpen(false);
    toast.success(`Format dokumen "${deletedName}" berhasil dihapus.`);
  };

  // Save Handler
  const handleSave = () => {
    updateSingleTemplate(selectedDocCode, currentTemplate);
  };

  // Reset to default
  const handleReset = () => {
    if (defaultDocumentTemplates[selectedDocCode]) {
      setCurrentTemplate(defaultDocumentTemplates[selectedDocCode]);
      toast.info('Template dikembalikan ke pengaturan default sistem.');
    } else {
      toast.info('Dokumen kustom tidak memiliki reset bawaan sistem.');
    }
  };

  // Dummy context for live preview
  const dummyContext = getDummyContextForModule(activeModule.id, docSettings);
  if (currentTemplate.code === 'berita_acara_sempro') {
    dummyContext.nama_mahasiswa = 'Bagas Irawan';
    dummyContext.nim = '221.372.104';
    dummyContext.judul_tugas_akhir = 'EFEKTIVITAS KOMBINASI FLASHCARD DAN TALKING STICK PADA SISWA KELAS V PUTRA MITQ JAMILURRAHMAN';
    dummyContext.tanggal_ujian = '25 December 2025';
    dummyContext.jam_ujian = '09.00-10.00';
    dummyContext.ruangan_ujian = 'Ruang Rapat Ketua STITMA';
    dummyContext.nama_ketua_sidang = 'Zulkifli Hayad, M.Pd.';
    dummyContext.daftar_nama_penguji = 'Dr. Syaiful Anam, M.Pd';
    dummyContext.nama_penguji_1 = 'Dr. Syaiful Anam, M.Pd';
    dummyContext.nama_pembimbing_1 = 'Zulkifli Hayad, M.Pd.';
    dummyContext.skor_akhir = '';
    dummyContext.nilai_huruf = '';
    dummyContext.nilai_sempro = '';
    dummyContext.kota_institusi = docSettings.default_city || 'Bantul';
    dummyContext.nama_kampus = docSettings.institution_line_2 || 'Sekolah Tinggi Ilmu Tarbiyah Madani';
  } else if (
    currentTemplate.code === 'surat_tugas_sempro' ||
    currentTemplate.code === 'jadwal_sempro'
  ) {
    dummyContext.nomor_surat = '171/q.a/B/STITMA/XI/2026';
    dummyContext.nama_mahasiswa = 'Alfil Hosen';
    dummyContext.nim = '231372102';
    dummyContext.program_studi = docSettings.program_name || 'Pendidikan Bahasa Arab';
    dummyContext.judul_tugas_akhir =
      "Analisis penerapan metode sam'iyah syafawiyah dalam mengembangkan kelancaran maharah kalam dan ketepatan pelafalan bahasa arab siswa kelas I MI ICBB tahun ajaran 2026/2027";
    dummyContext.tanggal_ujian = '01 December 2026';
    dummyContext.jam_ujian = '08.00 - Selesai';
    dummyContext.ruangan_ujian = 'Ruang Sidang Lt.2 Masjid';
    dummyContext.nama_ketua_sidang = 'M. Husni Arsyad, S.Hum., M.Pd.';
    dummyContext.nama_penguji_1 = 'Dr. Syaiful Anam, M.Pd., M.Pd.I.';
    dummyContext.daftar_nama_penguji = 'Dr. Syaiful Anam, M.Pd., M.Pd.I.';
    dummyContext.skor_akhir = '';
    dummyContext.nilai_huruf = '';
    dummyContext.nilai_sempro = '';
    dummyContext.status_revisi = '-';
    dummyContext.tahun_akademik = '2026/2027';
    dummyContext.kota_institusi = docSettings.default_city || 'Bantul';
    dummyContext.nama_kampus = 'Sekolah Tinggi Ilmu Tarbiyah Madani';
    dummyContext.daftar_kepada_yth =
      'M. Husni Arsyad, S.Hum., M.Pd.<br />Dr. Syaiful Anam, M.Pd., M.Pd.I.';
    dummyContext.tabel_penugasan_penguji = `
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
    `;
    dummyContext.tabel_jadwal_sempro = `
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
    `;
  } else if (
    currentTemplate.code === 'berita_acara_sidang' ||
    currentTemplate.code === 'surat_tugas_sidang' ||
    currentTemplate.code === 'jadwal_sidang_munaqosyah'
  ) {
    dummyContext.nomor_surat = '147/q.a/B/STITMA/XI/2026';
    dummyContext.nama_mahasiswa = 'Hamzah Abdul Azziz Alyas';
    dummyContext.nim = '221372316';
    dummyContext.program_studi = docSettings.program_name || 'Pendidikan Bahasa Arab';
    dummyContext.judul_tugas_akhir =
      'Implementasi Metode Istiqra’iyah Dalam Pembelajaran Nahwu Dengan Menggunakan Kitab Durus Al-Lughah Karya Dr. Abdurrahim Jilid 1 Pada Santri Kelas X Pondok Pesantren Mardhotullah Al-Islamy Gunungkidul Semester 2 Tahun Ajaran 2025/2026';
    dummyContext.tanggal_ujian = '12 November 2026';
    dummyContext.jam_ujian = '10.10 - Selesai';
    dummyContext.ruangan_ujian = 'R. Sidang Lt.2 Masjid';
    dummyContext.nama_ketua_sidang = 'Dr. Syaiful Anam, M.Pd.';
    dummyContext.nama_penguji_1 = 'Ibnu Fitrianto, M.Pd.';
    dummyContext.nama_penguji_2 = 'M. Husni Arsyad, S.Hum., M.Pd.';
    dummyContext.daftar_nama_penguji = 'Ibnu Fitrianto, M.Pd., M. Husni Arsyad, S.Hum., M.Pd.';
    dummyContext.skor_akhir = '';
    dummyContext.nilai_huruf = '';
    dummyContext.nilai_sidang = '';
    dummyContext.status_revisi = '-';
    dummyContext.tahun_akademik = '2026/2027';
    dummyContext.kota_institusi = docSettings.default_city || 'Bantul';
    dummyContext.nama_kampus = 'Sekolah Tinggi Ilmu Tarbiyah Madani';
    dummyContext.daftar_kepada_yth =
      'Dr. Syaiful Anam, M.Pd.<br />Ibnu Fitrianto, M.Pd.<br />M. Husni Arsyad, S.Hum., M.Pd.';
    dummyContext.tabel_penugasan_penguji = `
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
    `;
    dummyContext.tabel_jadwal_sidang = `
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
    `;
  } else {
    if (dummyContext.nilai_sempro === undefined) {
      dummyContext.nilai_sempro = '';
    }
    if (!dummyContext.nomor_surat) {
      dummyContext.nomor_surat = `154/q.a/B/STITMA/X/${new Date().getFullYear()}`;
    }
    if (!dummyContext.tanggal_ujian) {
      dummyContext.tanggal_ujian = '02 November 2026';
    }
    if (!dummyContext.jam_ujian) {
      dummyContext.jam_ujian = '09.30 - Selesai';
    }
    if (!dummyContext.ruangan_ujian) {
      dummyContext.ruangan_ujian = 'Ruang Sidang Lt 2 Masjid';
    }
    if (!dummyContext.nama_mahasiswa) {
      dummyContext.nama_mahasiswa = 'Rizki Sanjaya';
    }
    if (!dummyContext.nim) {
      dummyContext.nim = '231.372.118';
    }
    if (!dummyContext.judul_tugas_akhir) {
      dummyContext.judul_tugas_akhir = 'PENGGUNAAN BAHAN AJAR DALAM PEMBELAJARAN NAHWU KELAS VII, VIII, DAN IX DI MTS JAMILURROHMAN AS-SALAFY BANTUL YOGYAKARTA TAHUN AJARAN 2026/2027';
    }
    if (!dummyContext.nama_ketua_sidang) {
      dummyContext.nama_ketua_sidang = 'Muhammad Syafii Tampubolon, M.Pd.';
    }
    if (!dummyContext.daftar_nama_penguji) {
      dummyContext.daftar_nama_penguji = 'Zulkifli Hayad, M.Pd';
    }
    if (!dummyContext.tabel_penugasan_penguji) {
      dummyContext.tabel_penugasan_penguji = `
        <tr>
          <td style="border: 1px solid #1e293b; padding: 4px; text-align: center;">1</td>
          <td style="border: 1px solid #1e293b; padding: 4px 6px;">Muhammad Syafii Tampubolon, M.Pd.</td>
          <td style="border: 1px solid #1e293b; padding: 4px 6px; text-align: center;">Ketua Sidang</td>
        </tr>
        <tr>
          <td style="border: 1px solid #1e293b; padding: 4px; text-align: center;">2</td>
          <td style="border: 1px solid #1e293b; padding: 4px 6px;">Zulkifli Hayad, M.Pd</td>
          <td style="border: 1px solid #1e293b; padding: 4px 6px; text-align: center;">Penguji</td>
        </tr>
      `;
    }
  }
  const previewBodyText = interpolateVariables(currentTemplate.body_text_template || '', dummyContext);

  const effectiveOrientation = currentTemplate.orientation || docSettings.orientation || 'portrait';
  const isPortrait = effectiveOrientation === 'portrait';
  const miniHeaderBanner = getEffectiveHeaderBannerConfig(docSettings, effectiveOrientation);
  const miniFooterBanner = getEffectiveFooterBannerConfig(docSettings, effectiveOrientation);
  const currentContentMode = currentTemplate.content_mode || 'all';

  // Available database columns for the active module
  const availableDbCols = activeModule.tableDatasets[0]?.availableColumns || [];

  // Handler eksekusi langsung "Uji Cetak" yang mengisolasi lembar dokumen resmi
  const handleDirectTestPrint = async () => {
    toast.loading('Menyiapkan lembar cetak dokumen...', { id: 'test-print-toast' });
    try {
      await printElementById('admin-test-printable-document', {
        paperSize: docSettings?.paper_size || 'A4',
        orientation: currentTemplate.orientation || 'portrait',
        marginTop: effectiveMarginTop,
        marginBottom: effectiveMarginBottom,
        marginLeft: effectiveMarginLeft,
        marginRight: effectiveMarginRight,
        title: `${currentTemplate.document_title || 'Uji Cetak Dokumen'} - ${docSettings?.institution_line_1 || 'STITMA'}`,
      });
      toast.success('Dialog cetak berhasil dibuka.', { id: 'test-print-toast' });
    } catch (err) {
      console.error(err);
      toast.error('Gagal mencetak dokumen.', { id: 'test-print-toast' });
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER SECTION: PILIH / TAMBAH DOKUMEN & AKSI SIMPAN */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-card border rounded-xl shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="min-w-[240px]">
            <Label className="text-xs text-muted-foreground mb-1 block">Pilih Dokumen:</Label>
            <Select value={selectedDocCode} onValueChange={handleDocCodeChange}>
              <SelectTrigger className="font-semibold">
                <SelectValue placeholder="Pilih dokumen..." />
              </SelectTrigger>
              <SelectContent>
                {Object.values(templatesMap).map((tmpl) => (
                  <SelectItem key={tmpl.code} value={tmpl.code}>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>{tmpl.name}</span>
                      {defaultDocumentTemplates[tmpl.code] ? (
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 ml-1">Bawaan</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 ml-1 text-muted-foreground">Kustom</Badge>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Dialog open={newDocModalOpen} onOpenChange={setNewDocModalOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5 sm:mt-5 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Tambah Dokumen Baru
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Buat Dokumen Kustom Baru</DialogTitle>
                <DialogDescription className="text-xs">
                  Buat formulir atau surat resmi baru berbasis data aplikasi kampus.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3.5 py-2">
                <div className="space-y-1">
                  <Label className="text-xs">Nama Dokumen</Label>
                  <Input
                    placeholder="Contoh: Surat Keterangan Bimbingan Aktif"
                    value={newDocName}
                    onChange={(e) => {
                      setNewDocName(e.target.value);
                      if (!newDocCode) {
                        setNewDocCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '_'));
                      }
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Kode Unik Dokumen</Label>
                  <Input
                    placeholder="Contoh: surat_bimbingan_aktif"
                    value={newDocCode}
                    onChange={(e) => setNewDocCode(e.target.value)}
                  />
                  <p className="text-[10px] text-muted-foreground">Hanya huruf kecil, angka, dan underscore.</p>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Peruntukan Fitur Dokumen di Aplikasi</Label>
                  <Select value={newDocRole} onValueChange={(val) => {
                    setNewDocRole(val);
                    if (val === 'kartu_bimbingan_ta' || val === 'surat_pengesahan_proposal' || val === 'surat_pengesahan_tugas_akhir') {
                      setNewDocModule('tugas_akhir');
                    } else if (val === 'krs' || val === 'kartu_bimbingan_dpa') {
                      setNewDocModule('akademik');
                    }
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih peruntukan dokumen..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="kartu_bimbingan_ta">
                        <span className="font-semibold text-xs">Kartu Bimbingan Tugas Akhir</span>
                        <span className="text-[10px] text-muted-foreground block">Terkoneksi ke tombol Cetak Kartu Bimbingan TA (Mahasiswa, Dosen, Kaprodi)</span>
                      </SelectItem>
                      <SelectItem value="surat_pengesahan_proposal">
                        <span className="font-semibold text-xs">Surat Pengesahan Proposal TA</span>
                        <span className="text-[10px] text-muted-foreground block">Terkoneksi ke tombol Cetak Pengesahan Proposal TA</span>
                      </SelectItem>
                      <SelectItem value="surat_pengesahan_tugas_akhir">
                        <span className="font-semibold text-xs">Surat Pengesahan Tugas Akhir</span>
                        <span className="text-[10px] text-muted-foreground block">Terkoneksi ke tombol Cetak Pengesahan Naskah Tugas Akhir / Skripsi</span>
                      </SelectItem>
                      <SelectItem value="krs">
                        <span className="font-semibold text-xs">Kartu Rencana Studi (KRS)</span>
                        <span className="text-[10px] text-muted-foreground block">Terkoneksi ke tombol Cetak KRS Mahasiswa & DPA</span>
                      </SelectItem>
                      <SelectItem value="kartu_bimbingan_dpa">
                        <span className="font-semibold text-xs">Kartu Bimbingan Akademik (DPA)</span>
                        <span className="text-[10px] text-muted-foreground block">Terkoneksi ke tombol Bimbingan Perwalian DPA</span>
                      </SelectItem>
                      <SelectItem value="custom">
                        <span className="font-semibold text-xs">Dokumen Kustom Mandiri</span>
                        <span className="text-[10px] text-muted-foreground block">Formulir atau lembaran resmi akademik lainnya</span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Modul Sumber Data</Label>
                  <Select value={newDocModule} onValueChange={setNewDocModule}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih modul..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allModules.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          <div className="flex flex-col text-left">
                            <span className="font-medium text-xs">{m.name}</span>
                            <span className="text-[10px] text-muted-foreground">{m.description}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setNewDocModalOpen(false)}>
                  Batal
                </Button>
                <Button size="sm" onClick={handleCreateDocument}>
                  Buat Dokumen
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 sm:mt-5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
            onClick={() => setDeleteDialogOpen(true)}
            disabled={Object.keys(templatesMap).length <= 1}
            title={Object.keys(templatesMap).length <= 1 ? 'Minimal harus tersisa 1 template dokumen' : 'Hapus format dokumen yang dipilih'}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus Dokumen
          </Button>

          {/* ALERT DIALOG KONFIRMASI HAPUS DOKUMEN */}
          <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  <AlertDialogTitle>Hapus Format Dokumen?</AlertDialogTitle>
                </div>
                <AlertDialogDescription className="space-y-2 text-sm text-foreground/80 pt-2">
                  <span>
                    Anda yakin ingin menghapus template format dokumen berikut?
                  </span>
                  <div className="p-3 bg-muted/60 border rounded-md">
                    <p className="font-semibold text-foreground text-sm">{currentTemplate.name}</p>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">Kode: {currentTemplate.code}</p>
                  </div>
                  <p className="text-xs text-destructive font-medium">
                    Peringatan: Seluruh konfigurasi tata letak, kolom tabel, biodata, dan tanda tangan pada format dokumen ini akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
                  </p>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-2">
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteDocument}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Ya, Hapus Dokumen
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleReset} disabled={isUpdating} className="text-xs">
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isUpdating} className="gap-1.5 text-xs">
            <Save className="h-3.5 w-3.5" />
            {isUpdating ? 'Menyimpan...' : 'Simpan Perubahan'}
          </Button>
        </div>
      </div>

      {/* MAIN TWO-COLUMN BUILDER & LIVE PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 COLS): REORDERED DYNAMIC BUILDER FORMS */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* ============================================================== */}
          {/* 1. CEKLIST FOOTER DAN KOP SURAT                                */}
          {/* ============================================================== */}
          <Card className="shadow-xs border-primary/20">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-primary" />
                  1. Ceklist Footer dan Kop Surat
                </CardTitle>
                <Badge variant="outline" className="text-[10px] font-normal">
                  Layout & Header-Footer
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Tentukan elemen kop surat institusi, footer catatan kaki, serta posisi lembar dokumen.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Checklist Kop Surat */}
                <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">Kop Surat</Label>
                    <p className="text-[10px] text-muted-foreground">Header resmi institusi</p>
                  </div>
                  <Switch
                    checked={currentTemplate.show_kop}
                    onCheckedChange={(checked) => updateTemplateField('show_kop', checked)}
                  />
                </div>

                {/* Checklist Footer Dokumen */}
                <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">Footer Dokumen</Label>
                    <p className="text-[10px] text-muted-foreground">Catatan kaki & halaman</p>
                  </div>
                  <Switch
                    checked={currentTemplate.show_footer !== false}
                    onCheckedChange={(checked) => updateTemplateField('show_footer', checked)}
                  />
                </div>

                {/* Checklist Biodata Mahasiswa */}
                <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">Biodata Mahasiswa</Label>
                    <p className="text-[10px] text-muted-foreground">Kotak identitas mahasiswa</p>
                  </div>
                  <Switch
                    checked={currentTemplate.show_student_info}
                    onCheckedChange={(checked) => updateTemplateField('show_student_info', checked)}
                  />
                </div>

                {/* Checklist Barcode / QR Code Dokumen */}
                <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <QrCode className="h-3.5 w-3.5 text-primary" />
                      Barcode / QR Code
                    </Label>
                    <p className="text-[10px] text-muted-foreground">Stempel verifikasi keabsahan</p>
                  </div>
                  <Switch
                    checked={isDocumentQrEnabled(currentTemplate)}
                    onCheckedChange={(checked) => updateTemplateField('show_qr_code', checked)}
                  />
                </div>
              </div>

              {/* SUB-SEKSI: KONFIGURASI BARCODE & INFORMASI VERIFIKASI KHUSUS DOKUMEN INI */}
              {isDocumentQrEnabled(currentTemplate) && (
                <div className="p-3 bg-card border rounded-lg space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b pb-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-slate-900">
                      <QrCode className="h-3.5 w-3.5 text-primary" />
                      Pengaturan Letak & Isi Informasi Barcode Dokumen Ini
                    </Label>
                    <Badge variant="outline" className="text-[10px] font-normal w-fit">
                      Khusus {currentTemplate.name}
                    </Badge>
                  </div>

                  {docSettings.qr_code_enabled === false && (
                    <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Sakelar QR Code Global sedang dimatikan di tab <strong>1. Format Lembar &amp; Kop Surat</strong>. Aktifkan sakelar global agar barcode tampil saat dicetak.
                    </div>
                  )}

                  {/* Letak Barcode Khusus Dokumen Ini */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">Letak Barcode pada Dokumen</Label>
                      <Select
                        value={currentTemplate.qr_position || 'inherit'}
                        onValueChange={(val) => updateTemplateField('qr_position', val as DocumentQrPosition)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-white">
                          <SelectValue placeholder="Pilih letak barcode..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="inherit" className="text-xs">
                            Ikuti Pengaturan Global ({docSettings.qr_code_position === 'footer' ? 'Atas Footer Kiri' : 'Samping Tanda Tangan'})
                          </SelectItem>
                          <SelectItem value="footer_left" className="text-xs">
                            Pojok Kiri Atas Footer
                          </SelectItem>
                          <SelectItem value="signature_side" className="text-xs">
                            Di Bawah Konten / Samping Tanda Tangan
                          </SelectItem>
                          <SelectItem value="bottom_right" className="text-xs">
                            Pojok Kanan Bawah
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground leading-snug">
                        {!isPortrait
                          ? 'Pada dokumen lanskap, "Pojok Kiri Atas Footer" atau "Samping Tanda Tangan" menjaga tinggi halaman tetap muat 1 lembar.'
                          : 'Dokumen Hanya Teks Editor tanpa blok tanda tangan akan menaruh "Samping Tanda Tangan" tepat di bawah isi surat.'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">Informasi Saat Barcode Discan</Label>
                      <Select
                        value={currentTemplate.qr_verify_mode || 'global'}
                        onValueChange={(val) => updateTemplateField('qr_verify_mode', val as 'global' | 'custom')}
                      >
                        <SelectTrigger className="h-8 text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="global" className="text-xs">
                            Ikuti Pengaturan Global
                          </SelectItem>
                          <SelectItem value="custom" className="text-xs">
                            Atur Khusus Dokumen Ini
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground leading-snug">
                        Pilih "Atur Khusus Dokumen Ini" untuk menyalakan/mematikan informasi yang tampil di layar HP saat discan.
                      </p>
                    </div>
                  </div>

                  {/* Checklist Item Informasi Khusus Dokumen Ini */}
                  {currentTemplate.qr_verify_mode === 'custom' && (() => {
                    const effectiveFields = resolveEffectiveQrVerifyFields(currentTemplate, docSettings);
                    return (
                      <div className="space-y-2.5 p-2.5 bg-slate-50 border rounded-lg">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-700">Judul Dokumen di Layar Scan (Opsional)</Label>
                            <Input
                              value={currentTemplate.qr_custom_doc_title || ''}
                              onChange={(e) => updateTemplateField('qr_custom_doc_title', e.target.value)}
                              placeholder={currentTemplate.document_title || currentTemplate.name}
                              className="h-7 text-xs bg-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px] font-medium text-slate-700">Catatan Khusus di Layar Scan (Opsional)</Label>
                            <Input
                              value={currentTemplate.qr_custom_note || ''}
                              onChange={(e) => updateTemplateField('qr_custom_note', e.target.value)}
                              placeholder="Misal: Jadwal resmi berlaku sesuai edaran panitia"
                              className="h-7 text-xs bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {QR_VERIFY_FIELD_DEFINITIONS.map((def) => (
                            <div
                              key={def.key}
                              className="flex items-center justify-between gap-2 p-2 bg-white border rounded text-xs"
                            >
                              <div className="min-w-0">
                                <span className="text-[11px] font-medium text-slate-800 block truncate">{def.label}</span>
                                <span className="text-[9.5px] text-muted-foreground block truncate">{def.description}</span>
                              </div>
                              <Switch
                                checked={effectiveFields[def.key]}
                                onCheckedChange={(c) => handleToggleQrVerifyField(def.key, c)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Informasi Variabel Tambahan pada Barcode Dokumen Ini */}
                  <div className="p-2.5 bg-muted/30 border border-dashed rounded-lg space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800 flex items-center gap-1">
                        <Database className="h-3.5 w-3.5 text-primary" />
                        Info Variabel Tambahan di Barcode (Opsional, Maks. 6)
                      </span>
                      <span className="text-[9.5px] text-muted-foreground">Tampil saat QR discan HP</span>
                    </div>

                    {(currentTemplate.qr_custom_fields || []).length > 0 && (
                      <div className="space-y-1.5">
                        {(currentTemplate.qr_custom_fields || []).map((qrf, idx) => (
                          <div key={qrf.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded border">
                            <Input
                              value={qrf.label}
                              onChange={(e) => handleUpdateQrCustomField(idx, { label: e.target.value })}
                              placeholder="Label..."
                              className="h-7 text-xs sm:col-span-5"
                            />
                            <Input
                              value={qrf.value_template}
                              onChange={(e) => handleUpdateQrCustomField(idx, { value_template: e.target.value })}
                              placeholder="{{variabel}} atau teks..."
                              className="h-7 text-xs font-mono sm:col-span-6"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 sm:col-span-1 justify-self-end"
                              onClick={() => handleRemoveQrCustomField(idx)}
                              title={`Hapus info ${qrf.label}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-4">
                        <Select value={selectedQrVarKey} onValueChange={handleSelectQrVarKey}>
                          <SelectTrigger className="h-8 text-xs bg-white">
                            <SelectValue placeholder="Pilih variabel..." />
                          </SelectTrigger>
                          <SelectContent>
                            {activeModule.textVariables.map((v) => (
                              <SelectItem key={v.key} value={v.key} className="text-xs">
                                {v.label} ({`{{${v.key}}}`})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          placeholder="Label info..."
                          value={newQrFieldLabel}
                          onChange={(e) => setNewQrFieldLabel(e.target.value)}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          placeholder="Nilai / {{variabel}}..."
                          value={newQrFieldValue}
                          onChange={(e) => setNewQrFieldValue(e.target.value)}
                          className="h-8 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleAddQrCustomField}
                          className="h-8 w-full text-xs gap-1 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tambah
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-SEKSI: KONFIGURASI ITEM BIODATA MAHASISWA DARI DATABASE */}
              {currentTemplate.show_student_info && (
                <div className="p-3 bg-card border rounded-lg space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b pb-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-slate-900">
                      <Database className="h-3.5 w-3.5 text-primary" />
                      Item Biodata yang Ditampilkan (Dapat Dipilih & Ditambah dari Database):
                    </Label>
                    <span className="text-[10px] text-muted-foreground">
                      Pasti muncul di kotak identitas mahasiswa
                    </span>
                  </div>

                  {/* DAFTAR ITEM BIODATA TERPILIH */}
                  <div className="space-y-1.5 border rounded-lg p-2.5 bg-slate-50">
                    {(currentTemplate.student_bio_fields && currentTemplate.student_bio_fields.length > 0
                      ? currentTemplate.student_bio_fields
                      : defaultStudentBioFields
                    ).map((field, idx) => (
                      <div
                        key={field.key}
                        className="flex items-center justify-between gap-2 p-1.5 bg-white border rounded text-xs shadow-xs hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-center gap-2 flex-1">
                          <Badge variant="outline" className="h-5 w-5 p-0 flex items-center justify-center text-[10px] font-bold text-slate-500 bg-slate-50 shrink-0">
                            #{idx + 1}
                          </Badge>
                          <Input
                            value={field.label}
                            onChange={(e) => handleUpdateBioLabel(idx, e.target.value)}
                            placeholder="Label judul biodata..."
                            className="h-7 text-xs font-medium max-w-[220px]"
                          />
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="secondary" className="text-[10px] font-mono py-0.5 px-2 bg-slate-100 text-slate-700">
                            {`{{${field.key}}}`}
                          </Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 rounded"
                            onClick={() => handleRemoveBioField(idx)}
                            title={`Hapus item ${field.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* FORM TAMBAH ITEM BIODATA DARI DATABASE */}
                  <div className="p-2.5 bg-muted/40 border border-dashed rounded-lg space-y-2">
                    <div className="text-[11px] font-semibold text-slate-800 flex items-center gap-1">
                      <PlusCircle className="h-3.5 w-3.5 text-primary" />
                      Tambah Data Baru ke Kotak Biodata:
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-5">
                        <Select value={selectedBioKey} onValueChange={handleSelectBioKey}>
                          <SelectTrigger className="h-8 text-xs bg-white">
                            <SelectValue placeholder="Pilih data dari database..." />
                          </SelectTrigger>
                          <SelectContent>
                            <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase">
                              Data Mahasiswa & Perkuliahan ({activeModule.name}):
                            </div>
                            {activeModule.textVariables.map((v) => (
                              <SelectItem key={v.key} value={v.key} className="text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span>{v.label}</span>
                                  <span className="text-[10px] text-muted-foreground font-mono">({`{{${v.key}}}`})</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-5">
                        <Input
                          placeholder="Label judul (misal: Judul Skripsi)..."
                          value={newBioLabel}
                          onChange={(e) => setNewBioLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBioField();
                            }
                          }}
                          className="h-8 text-xs bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleAddBioField}
                          className="h-8 w-full text-xs gap-1 whitespace-nowrap shadow-xs"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tambah
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Orientasi Lembar Kertas */}
              <div className="space-y-1.5 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-medium">Orientasi Kertas Cetak</Label>
                    <p className="text-[10px] text-muted-foreground">
                      Ditentukan langsung oleh Admin agar format cetak terkunci rapi bagi civitas.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={isPortrait ? 'default' : 'outline'}
                      className="h-8 text-xs justify-center gap-1"
                      onClick={() => updateTemplateField('orientation', 'portrait')}
                    >
                      <FileText className="h-3 w-3" />
                      Portrait (Tegak)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={!isPortrait ? 'default' : 'outline'}
                      className="h-8 text-xs justify-center gap-1"
                      onClick={() => updateTemplateField('orientation', 'landscape')}
                    >
                      <FileText className="h-3 w-3 rotate-90" />
                      Landscape (Mendatar)
                    </Button>
                  </div>
                </div>
              </div>

              {/* Kustomisasi Margin Dokumen Ini */}
              <div className="space-y-2 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Sliders className="h-3.5 w-3.5 text-primary" />
                      Margin Dokumen Ini (mm)
                    </Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {currentTemplate.custom_margins?.top !== undefined
                        ? 'Kustom khusus dokumen ini aktif'
                        : !currentTemplate.show_kop
                        ? `Otomatis memakai standar tanpa kop (Atas: ${docSettings?.margin_top_without_kop ?? 20} mm)`
                        : `Otomatis memakai standar dengan kop (Atas: ${docSettings?.margin_top ?? 20} mm)`}
                    </p>
                  </div>
                  {currentTemplate.custom_margins && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] text-destructive hover:bg-destructive/10 px-2"
                      onClick={() => updateTemplateField('custom_margins', undefined)}
                    >
                      Reset ke Global
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Atas (Top)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder={String(effectiveMarginTop)}
                      value={currentTemplate.custom_margins?.top ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Number(e.target.value);
                        updateTemplateField('custom_margins', {
                          ...(currentTemplate.custom_margins || {}),
                          top: val,
                        });
                      }}
                      className="h-7 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Bawah (Bottom)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder={String(effectiveMarginBottom)}
                      value={currentTemplate.custom_margins?.bottom ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Number(e.target.value);
                        updateTemplateField('custom_margins', {
                          ...(currentTemplate.custom_margins || {}),
                          bottom: val,
                        });
                      }}
                      className="h-7 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Kiri (Left)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder={String(effectiveMarginLeft)}
                      value={currentTemplate.custom_margins?.left ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Number(e.target.value);
                        updateTemplateField('custom_margins', {
                          ...(currentTemplate.custom_margins || {}),
                          left: val,
                        });
                      }}
                      className="h-7 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Kanan (Right)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder={String(effectiveMarginRight)}
                      value={currentTemplate.custom_margins?.right ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? undefined : Number(e.target.value);
                        updateTemplateField('custom_margins', {
                          ...(currentTemplate.custom_margins || {}),
                          right: val,
                        });
                      }}
                      className="h-7 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ============================================================== */}
          {/* 2. JUDUL UTAMA DOKUMEN                                         */}
          {/* ============================================================== */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Type className="h-4 w-4 text-primary" />
                2. Judul Utama Dokumen
              </CardTitle>
              <CardDescription className="text-xs">
                Tentukan teks judul resmi dan subjudul identitas dokumen.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Judul Utama Dokumen (Kapital)</Label>
                <Input
                  value={currentTemplate.document_title}
                  onChange={(e) => updateTemplateField('document_title', e.target.value)}
                  placeholder="Contoh: KARTU KENDALI BIMBINGAN TUGAS AKHIR"
                  className="font-bold text-xs uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Subjudul Dokumen</Label>
                <Input
                  value={currentTemplate.document_subtitle}
                  onChange={(e) => updateTemplateField('document_subtitle', e.target.value)}
                  placeholder="Contoh: PROGRAM STUDI PENDIDIKAN BAHASA ARAB"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium flex items-center gap-1.5">
                    <Type className="h-3.5 w-3.5 text-primary" />
                    Jenis Huruf Dokumen (Font Family)
                  </Label>
                  <span className="text-[10px] text-muted-foreground font-mono">Times New Roman / Arial / dll</span>
                </div>
                <Select
                  value={currentTemplate.font_family || 'Times New Roman'}
                  onValueChange={(val) => updateTemplateField('font_family', val)}
                >
                  <SelectTrigger className="text-xs h-8 bg-white">
                    <SelectValue placeholder="Pilih Jenis Huruf..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Times New Roman" className="text-xs" style={{ fontFamily: 'Times New Roman' }}>
                      Times New Roman (Standar Surat Dinas & Skripsi)
                    </SelectItem>
                    <SelectItem value="Arial" className="text-xs" style={{ fontFamily: 'Arial' }}>
                      Arial (Formal Sans)
                    </SelectItem>
                    <SelectItem value="Calibri" className="text-xs" style={{ fontFamily: 'Calibri' }}>
                      Calibri (Modern)
                    </SelectItem>
                    <SelectItem value="Cambria" className="text-xs" style={{ fontFamily: 'Cambria' }}>
                      Cambria (Serif Elegan)
                    </SelectItem>
                    <SelectItem value="Georgia" className="text-xs" style={{ fontFamily: 'Georgia' }}>
                      Georgia (Serif Klasik)
                    </SelectItem>
                    <SelectItem value="Garamond" className="text-xs" style={{ fontFamily: 'Garamond' }}>
                      Garamond (Prestisius)
                    </SelectItem>
                    <SelectItem value="Inter" className="text-xs" style={{ fontFamily: 'Inter' }}>
                      Inter (Bawaan Sistem)
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  Jenis huruf ini akan diterapkan ke seluruh lembar dokumen resmi (judul utama, subjudul, narasi, tabel, hingga tanda tangan).
                </p>

                {/* Pratinjau Tipografi Judul & Subjudul */}
                <div className="p-3 bg-slate-50 border rounded-lg text-center space-y-1 mt-2">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block font-sans">
                    Pratinjau Tipografi Judul & Subjudul Dokumen:
                  </span>
                  <div
                    className="text-sm font-bold tracking-wide uppercase text-slate-900"
                    style={{ fontFamily: currentTemplate.font_family || 'Times New Roman' }}
                  >
                    {currentTemplate.document_title || 'JUDUL UTAMA DOKUMEN'}
                  </div>
                  {currentTemplate.document_subtitle && (
                    <div
                      className="text-xs font-semibold tracking-normal text-slate-700 uppercase"
                      style={{ fontFamily: currentTemplate.font_family || 'Times New Roman' }}
                    >
                      {currentTemplate.document_subtitle}
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ============================================================== */}
          {/* 3. TEKS EDITOR / TABEL BUILDER (PILIHAN & DATABASE BEBAS)      */}
          {/* ============================================================== */}
          <Card className="shadow-xs border-primary/20">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <LayoutTemplate className="h-4 w-4 text-primary" />
                    3. Teks Editor & Tabel Builder
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Admin dapat memilih format teks editor, tabel builder, atau keduanya. Database bebas dipilih dan kolom/narasi bisa ditambah.
                  </CardDescription>
                </div>

                <Badge variant="outline" className="text-[10px] w-fit">
                  Database: {activeModule.name}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* PEMILIHAN DATABASE BEBAS */}
              <div className="p-3 bg-slate-50 border rounded-lg space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Database className="h-4 w-4 text-primary" />
                    Pilih Modul Sumber Data Database:
                  </div>
                  <Select
                    value={currentTemplate.data_source_module || 'tugas_akhir'}
                    onValueChange={(val) => {
                      updateTemplateField('data_source_module', val);
                      const mod = getDataSourceModuleById(val);
                      if (mod.tableDatasets[0]) {
                        updateTemplateField('table_dataset_id', mod.tableDatasets[0].datasetId);
                        updateTemplateField(
                          'columns',
                          mod.tableDatasets[0].availableColumns.map((c) => ({
                            id: c.id,
                            label: c.label,
                            enabled: true,
                          }))
                        );
                      }
                      setSelectedFieldForNewCol('');
                      setNewColumnLabel('');
                      toast.success(`Modul data dialihkan ke ${mod.name}`);
                    }}
                  >
                    <SelectTrigger className="text-xs h-8 sm:w-[260px] bg-white">
                      <SelectValue placeholder="Pilih modul..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allModules.map((m) => (
                        <SelectItem key={m.id} value={m.id} className="text-xs">
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[11px] text-muted-foreground">{activeModule.description}</p>
              </div>

              {/* PEMILIHAN TIPE KONTEN: TEKS EDITOR ATAU TABEL BUILDER ATAU KEDUANYA */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Pilih Format Isi Dokumen:</Label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleContentModeChange('all')}
                    className={`py-2 px-3 text-xs rounded-lg border flex flex-col items-center justify-center gap-1 text-center transition-all ${
                      currentContentMode === 'all'
                        ? 'border-primary bg-primary/10 text-primary font-semibold shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <AlignLeft className="h-3.5 w-3.5" /> + <TableIcon className="h-3.5 w-3.5" />
                    </span>
                    <span>Keduanya (Teks & Tabel)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleContentModeChange('text_only')}
                    className={`py-2 px-3 text-xs rounded-lg border flex flex-col items-center justify-center gap-1 text-center transition-all ${
                      currentContentMode === 'text_only'
                        ? 'border-primary bg-primary/10 text-primary font-semibold shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                    <span>Hanya Teks Editor</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleContentModeChange('table_only')}
                    className={`py-2 px-3 text-xs rounded-lg border flex flex-col items-center justify-center gap-1 text-center transition-all ${
                      currentContentMode === 'table_only'
                        ? 'border-primary bg-primary/10 text-primary font-semibold shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                    <span>Hanya Tabel Builder</span>
                  </button>
                </div>
              </div>

              {/* A. BAGIAN TEKS EDITOR / NARASI */}
              {currentContentMode !== 'table_only' && (
                <div className="p-3.5 border border-primary/20 bg-card rounded-lg space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-slate-900">
                      <AlignLeft className="h-3.5 w-3.5 text-primary" />
                      Teks Editor / Narasi Surat Keterangan
                    </div>
                    <Switch
                      checked={currentTemplate.body_text_enabled !== false}
                      onCheckedChange={(checked) => updateTemplateField('body_text_enabled', checked)}
                    />
                  </div>

                  {currentTemplate.body_text_enabled !== false && (
                    <div className="space-y-3">
                      <DocumentRichTextEditor
                        value={currentTemplate.body_text_template || ''}
                        onChange={(html) => updateTemplateField('body_text_template', html)}
                        availableVariables={combinedVariables}
                        fontFamily={currentTemplate.font_family || 'Times New Roman'}
                        placeholder="Ketik isi surat atau narasi di sini. Gunakan tombol perataan teks (kiri, tengah, kanan, justify), daftar poin/nomor, serta tombol '+ Variabel Database' atau 'Tabel' untuk menyisipkan data otomatis..."
                      />
                      <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Info className="h-3 w-3 text-primary shrink-0" />
                        Variabel seperti <code className="bg-muted px-1 rounded font-mono text-primary font-semibold">{"{{nama_mahasiswa}}"}</code> atau tabel biodata otomatis diisi dengan data asli dari database kampus saat dicetak.
                      </p>

                      {/* Sub-Bab Catatan / Tata Tertib Tambahan */}
                      <div className="pt-2 border-t space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold flex items-center gap-1.5">
                            <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                            Sertakan Poin Catatan / Tata Tertib di Bawah Teks
                          </Label>
                          <Switch
                            checked={currentTemplate.rules_note_enabled}
                            onCheckedChange={(checked) => updateTemplateField('rules_note_enabled', checked)}
                          />
                        </div>
                        {currentTemplate.rules_note_enabled && (
                          <div className="space-y-2 pl-2 border-l-2 border-primary/30">
                            <Input
                              value={currentTemplate.rules_note_title}
                              onChange={(e) => updateTemplateField('rules_note_title', e.target.value)}
                              placeholder="Ketentuan & Tata Tertib:"
                              className="text-xs font-semibold h-7"
                            />
                            <Textarea
                              rows={2}
                              value={currentTemplate.rules_note_text}
                              onChange={(e) => updateTemplateField('rules_note_text', e.target.value)}
                              placeholder="1. Poin aturan..."
                              className="text-xs"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* B. BAGIAN TABEL BUILDER (DATA BERULANG DENGAN TOMBOL DELETE & PEMILIH DATABASE) */}
              {currentContentMode !== 'text_only' && (
                <div className="p-3.5 border border-primary/20 bg-card rounded-lg space-y-3.5">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-slate-900">
                      <TableIcon className="h-3.5 w-3.5 text-primary" />
                      Tabel Builder (Kolom Data Dinamis)
                    </div>
                    <Switch
                      checked={currentTemplate.table_enabled !== false}
                      onCheckedChange={(checked) => updateTemplateField('table_enabled', checked)}
                    />
                  </div>

                  {currentTemplate.table_enabled !== false && (
                    <div className="space-y-3.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-800">Daftar Kolom Tabel yang Ditampilkan:</span>
                        <span className="text-[10px] text-muted-foreground">
                          Semua kolom di bawah pasti muncul di dokumen. Klik tombol hapus untuk menghilangkan kolom.
                        </span>
                      </div>

                      {/* DAFTAR BARIS KOLOM (DILENGKAPI TOMBOL DELETE PADA SETIAP BARIS) */}
                      <div className="space-y-2 border rounded-lg p-2.5 bg-slate-50">
                        {(currentTemplate.columns || []).map((col, idx) => {
                          const baseId = col.id.split('_')[0];
                          const matchedField = availableDbCols.find((c) => c.id === baseId);
                          const isCustom = col.is_custom || baseId === 'custom' || baseId === 'col';

                          return (
                            <div
                              key={col.id}
                              className="flex items-center justify-between gap-3 p-2 bg-white border rounded-lg shadow-xs text-xs hover:border-slate-300 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 flex-1">
                                <Badge variant="outline" className="h-6 w-6 p-0 flex items-center justify-center text-[10px] font-bold text-slate-600 bg-slate-50 shrink-0">
                                  #{idx + 1}
                                </Badge>
                                <Input
                                  value={col.label}
                                  onChange={(e) => updateColumnLabel(col.id, e.target.value)}
                                  placeholder="Nama judul kolom..."
                                  className="h-8 text-xs font-semibold max-w-[240px]"
                                />
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-mono py-0.5 px-2 bg-slate-100 text-slate-700 flex items-center gap-1"
                                >
                                  {isCustom ? (
                                    <>
                                      <Tag className="h-2.5 w-2.5 text-amber-600" />
                                      <span>Manual / Kosong</span>
                                    </>
                                  ) : (
                                    <>
                                      <Database className="h-2.5 w-2.5 text-primary" />
                                      <span>{matchedField?.label || col.id}</span>
                                    </>
                                  )}
                                </Badge>

                                {/* TOMBOL DELETE PADA SETIAP BARIS KOLOM */}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 rounded-md"
                                  onClick={() => removeColumn(col.id)}
                                  title={`Hapus kolom ${col.label} dari dokumen`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* FORM TAMBAH KOLOM BARU (MEMILIH & MENGAITKAN DATA DARI DATABASE) */}
                      <div className="p-3 bg-muted/40 border border-dashed rounded-lg space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <PlusCircle className="h-4 w-4 text-primary" />
                          Tambah Kolom Baru ke Tabel:
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Pilih sumber data dari database atau buat kolom manual/kosong, lalu sesuaikan judul kolomnya.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                          {/* 1. Pemilih Sumber Field Database */}
                          <div className="sm:col-span-5">
                            <Select
                              value={selectedFieldForNewCol}
                              onValueChange={handleSelectFieldForNewCol}
                            >
                              <SelectTrigger className="h-8 text-xs bg-white">
                                <SelectValue placeholder="Pilih field database..." />
                              </SelectTrigger>
                              <SelectContent>
                                <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase">
                                  Field Database ({activeModule.name}):
                                </div>
                                {availableDbCols.map((c) => (
                                  <SelectItem key={c.id} value={c.id} className="text-xs">
                                    <div className="flex items-center gap-1.5">
                                      <Database className="h-3 w-3 text-primary shrink-0" />
                                      <span>{c.label}</span>
                                      <span className="text-[10px] text-muted-foreground font-mono">({c.id})</span>
                                    </div>
                                  </SelectItem>
                                ))}
                                <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase border-t mt-1">
                                  Kolom Kustom:
                                </div>
                                <SelectItem value="custom_blank" className="text-xs">
                                  <div className="flex items-center gap-1.5">
                                    <Tag className="h-3 w-3 text-amber-600 shrink-0" />
                                    <span>Kolom Manual / Kosong (Tulis Tangan / Paraf)</span>
                                  </div>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {/* 2. Input Label Judul Kolom */}
                          <div className="sm:col-span-5">
                            <Input
                              placeholder="Judul kolom di tabel..."
                              value={newColumnLabel}
                              onChange={(e) => setNewColumnLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddColumn();
                                }
                              }}
                              className="h-8 text-xs bg-white"
                            />
                          </div>

                          {/* 3. Tombol Tambahkan */}
                          <div className="sm:col-span-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleAddColumn}
                              className="h-8 w-full text-xs gap-1 whitespace-nowrap shadow-xs"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Tambah
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ============================================================== */}
          {/* 4. PENGESAHAN & TANDA TANGAN                                   */}
          {/* ============================================================== */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  4. Pengesahan & Tanda Tangan
                </CardTitle>
                <Button size="sm" variant="outline" onClick={addSigner} className="h-7 text-xs gap-1">
                  <Plus className="h-3 w-3" /> Tambah Penandatangan
                </Button>
              </div>
              <CardDescription className="text-xs">
                Tentukan siapa saja yang menandatangani, status peran (Menyetujui/Mengetahui), serta daftar tembusan resmi.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {/* PENGATURAN JARAK & POSISI TANDA TANGAN */}
              <div className="p-3 bg-muted/40 rounded-lg border space-y-2">
                <div className="space-y-0.5">
                  <Label className="text-xs font-semibold">Posisi & Jarak Tanda Tangan</Label>
                  <p className="text-[10px] text-muted-foreground">
                    Atur posisi blok tanda tangan terhadap konten terakhir (tabel atau catatan) dokumen.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <Button
                    type="button"
                    variant={currentTemplate.signature_spacing === 'normal' || !currentTemplate.signature_spacing ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-auto py-2 flex-col gap-0.5 text-center"
                    onClick={() => updateTemplateField('signature_spacing', 'normal')}
                  >
                    <span className="font-semibold text-xs">Proporsional (~2.5 cm)</span>
                    <span className="text-[9px] opacity-80">(Mengalir Alami)</span>
                  </Button>
                  <Button
                    type="button"
                    variant={currentTemplate.signature_spacing === 'compact' ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-auto py-2 flex-col gap-0.5 text-center"
                    onClick={() => updateTemplateField('signature_spacing', 'compact')}
                  >
                    <span className="font-semibold text-xs">Rapat (~1.5 cm)</span>
                    <span className="text-[9px] opacity-80">(Lebih Dekat)</span>
                  </Button>
                  <Button
                    type="button"
                    variant={currentTemplate.signature_spacing === 'spacious' ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-auto py-2 flex-col gap-0.5 text-center"
                    onClick={() => updateTemplateField('signature_spacing', 'spacious')}
                  >
                    <span className="font-semibold text-xs">Lebar (~4 cm)</span>
                    <span className="text-[9px] opacity-80">(Jarak Lapang)</span>
                  </Button>
                  <Button
                    type="button"
                    variant={currentTemplate.signature_spacing === 'bottom' ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-auto py-2 flex-col gap-0.5 text-center"
                    onClick={() => updateTemplateField('signature_spacing', 'bottom')}
                  >
                    <span className="font-semibold text-xs">Dasar Lembar</span>
                    <span className="text-[9px] opacity-80">(Paling Bawah)</span>
                  </Button>
                </div>
              </div>

              {/* PENGATURAN TATA LETAK PENGESAHAN TUNGGAL (1 PENGESAHAN) */}
              <div className="p-3 bg-muted/40 rounded-lg border space-y-2">
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Tata Letak Pengesahan Tunggal (1 Tanda Tangan)</Label>
                    <Badge variant="outline" className="text-[9px]">Khusus 1 Pengesahan</Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Tentukan perataan posisi jika dokumen hanya memiliki 1 penandatangan aktif (misal: Dosen Pembimbing pada Nota Dinas).
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Button
                    type="button"
                    variant={currentTemplate.single_signature_align === 'left' ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-8 gap-1.5 justify-center"
                    onClick={() => updateTemplateField('single_signature_align', 'left')}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                    <span>Rata Kiri</span>
                  </Button>
                  <Button
                    type="button"
                    variant={currentTemplate.single_signature_align === 'center' || !currentTemplate.single_signature_align ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-8 gap-1.5 justify-center"
                    onClick={() => updateTemplateField('single_signature_align', 'center')}
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                    <span>Rata Tengah</span>
                  </Button>
                  <Button
                    type="button"
                    variant={currentTemplate.single_signature_align === 'right' ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs h-8 gap-1.5 justify-center"
                    onClick={() => updateTemplateField('single_signature_align', 'right')}
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                    <span>Rata Kanan (Surat Dinas)</span>
                  </Button>
                </div>
              </div>

              {/* TOGGLE TAMPILKAN KOTA & TANGGAL DI ATAS TANDA TANGAN */}
              <div className="space-y-3 p-3 bg-muted/40 rounded-lg border">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">Tampilkan Kota & Tanggal Pengesahan</Label>
                    <p className="text-[10px] text-muted-foreground">
                      Contoh: "{docSettings.default_city || 'Ponorogo'}, 21 Oktober 2026" di sisi kanan atas tanda tangan
                    </p>
                  </div>
                  <Switch
                    checked={currentTemplate.show_signature_date !== false}
                    onCheckedChange={(checked) => updateTemplateField('show_signature_date', checked)}
                  />
                </div>

                {currentTemplate.show_signature_date !== false && (
                  <div className="space-y-1.5 pt-2 border-t">
                    <Label className="text-xs">Mekanisme Penetapan Tanggal</Label>
                    <Select
                      value={currentTemplate.date_source || docSettings.date_source || 'last_signature'}
                      onValueChange={(val) => updateTemplateField('date_source', val as 'last_signature' | 'today')}
                    >
                      <SelectTrigger className="text-xs h-8">
                        <SelectValue placeholder="Pilih mekanisme tanggal..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="last_signature" className="text-xs">
                          Mengikuti Pengesahan Terakhir (Rekomendasi)
                        </SelectItem>
                        <SelectItem value="today" className="text-xs">
                          Tanggal Hari Ini (Real-Time Cetak)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {/* DAFTAR PENANDATANGAN */}
              <div className="space-y-3">
                {(currentTemplate.signatures || []).map((sig, idx) => (
                  <div key={sig.id} className="p-3 border rounded-lg bg-slate-50 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={sig.enabled}
                          onCheckedChange={(checked) => updateSignerField(sig.id, 'enabled', checked)}
                        />
                        <span className="font-semibold text-slate-800">Penandatangan #{idx + 1}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-destructive hover:bg-destructive/10"
                        onClick={() => removeSigner(sig.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {/* Sumber Akun Pejabat Penandatangan (Skema B) */}
                    {(() => {
                      const effectiveRoleType =
                        sig.role_type ||
                        (sig.id === 'kaprodi'
                          ? 'kaprodi'
                          : sig.id === 'dekan'
                          ? 'dekan'
                          : sig.id.includes('advisor_1') || sig.id.includes('pembimbing')
                          ? 'advisor_1'
                          : sig.id.includes('advisor_2')
                          ? 'advisor_2'
                          : sig.id.includes('dpa')
                          ? 'dpa'
                          : sig.id.includes('pemohon') || sig.id.includes('student')
                          ? 'student'
                          : 'custom');

                      return (
                        <div className="space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-md">
                          <Label className="text-[11px] font-semibold text-slate-700">Sumber Pejabat / Akun Penandatangan:</Label>
                          <Select
                            value={effectiveRoleType}
                            onValueChange={(val) => handleRoleTypeChange(sig.id, val)}
                          >
                            <SelectTrigger className="h-7 text-xs bg-white border-slate-300">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="kaprodi" className="text-xs">
                                🎓 Ketua Program Studi (Kaprodi) — Otomatis Akun Kaprodi
                              </SelectItem>
                              <SelectItem value="dekan" className="text-xs">
                                🏛️ Dekan Fakultas / Pimpinan — Otomatis Akun Dekan
                              </SelectItem>
                              <SelectItem value="advisor_1" className="text-xs">
                                👨‍🏫 Dosen Pembimbing I — Otomatis Pembimbing 1 Mahasiswa
                              </SelectItem>
                              <SelectItem value="advisor_2" className="text-xs">
                                👨‍🏫 Dosen Pembimbing II — Otomatis Pembimbing 2 Mahasiswa
                              </SelectItem>
                              <SelectItem value="dpa" className="text-xs">
                                📋 Dosen Pembimbing Akademik (DPA) — Otomatis DPA Mahasiswa
                              </SelectItem>
                              <SelectItem value="student" className="text-xs">
                                👤 Mahasiswa Pemohon — Otomatis Akun Mahasiswa
                              </SelectItem>
                              <SelectItem value="custom" className="text-xs">
                                ✍️ Pejabat Kustom / Lainnya (Input Manual)
                              </SelectItem>
                            </SelectContent>
                          </Select>

                          {effectiveRoleType === 'kaprodi' && (
                            <p className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              🔗 <strong>Terhubung ke Akun Kaprodi:</strong> {docSettings.kaprodi_name || 'Belum dipilih di Pengaturan Dokumen'} {docSettings.kaprodi_signature_url ? '(✓ TTD Digital Tersedia)' : '(Belum upload TTD di profil)'}
                            </p>
                          )}
                          {effectiveRoleType === 'dekan' && (
                            <p className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              🔗 <strong>Terhubung ke Akun Dekan:</strong> {docSettings.dekan_name || 'Belum dipilih di Pengaturan Dokumen'} {docSettings.dekan_signature_url ? '(✓ TTD Digital Tersedia)' : '(Belum upload TTD di profil)'}
                            </p>
                          )}
                          {effectiveRoleType === 'advisor_1' && (
                            <p className="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              🔗 <strong>Dinamis:</strong> Mengambil nama & tanda tangan dosen pembimbing 1 dari pengajuan tugas akhir mahasiswa terkait.
                            </p>
                          )}
                          {effectiveRoleType === 'advisor_2' && (
                            <p className="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              🔗 <strong>Dinamis:</strong> Mengambil nama & tanda tangan dosen pembimbing 2 dari pengajuan tugas akhir mahasiswa terkait.
                            </p>
                          )}
                          {effectiveRoleType === 'dpa' && (
                            <p className="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              🔗 <strong>Dinamis:</strong> Mengambil nama & tanda tangan DPA dari angkatan/rombel mahasiswa terkait.
                            </p>
                          )}
                          {effectiveRoleType === 'student' && (
                            <p className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                              🔗 <strong>Dinamis:</strong> Mengambil nama & NIM mahasiswa yang membuka/mengunduh dokumen.
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Label Jabatan</Label>
                        <Input
                          value={sig.role_label}
                          onChange={(e) => updateSignerField(sig.id, 'role_label', e.target.value)}
                          placeholder="Contoh: Dosen Pembimbing I / Ketua Program Studi"
                          className="h-7 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">Status Pengesahan</Label>
                        <Select
                          value={sig.signer_status || 'mengetahui'}
                          onValueChange={(val) => updateSignerField(sig.id, 'signer_status', val)}
                        >
                          <SelectTrigger className="h-7 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mengetahui" className="text-xs">Mengetahui</SelectItem>
                            <SelectItem value="menyetujui" className="text-xs">Menyetujui</SelectItem>
                            <SelectItem value="pemohon" className="text-xs">Pemohon / Mahasiswa</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Nama Kustom (Opsional)</Label>
                        <Input
                          value={sig.custom_name || ''}
                          onChange={(e) => updateSignerField(sig.id, 'custom_name', e.target.value)}
                          placeholder="Kosongkan jika otomatis dari akun..."
                          className="h-7 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">NIDN</Label>
                        <Input
                          value={sig.custom_id_number || ''}
                          onChange={(e) => updateSignerField(sig.id, 'custom_id_number', e.target.value)}
                          placeholder="Nomor identitas dosen..."
                          className="h-7 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                      <span className="text-[11px] text-muted-foreground">Metode Tanda Tangan:</span>
                      <div className="flex items-center gap-1 bg-muted p-0.5 rounded text-[10px]">
                        <button
                          type="button"
                          onClick={() => updateSignerField(sig.id, 'use_digital_signature', true)}
                          className={`px-2 py-0.5 rounded transition-all ${
                            sig.use_digital_signature ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground'
                          }`}
                        >
                          Digital (Akun)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSignerField(sig.id, 'use_digital_signature', false)}
                          className={`px-2 py-0.5 rounded transition-all ${
                            !sig.use_digital_signature ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground'
                          }`}
                        >
                          Tanda Tangan Basah
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* DAFTAR TEMBUSAN RESMI (CARBON COPY / CC) */}
              <div className="pt-3 border-t space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5 text-primary" />
                      Tembusan (Carbon Copy / CC)
                    </Label>
                    <p className="text-[10px] text-muted-foreground">Daftar pihak penerima tembusan resmi dokumen</p>
                  </div>
                  <Switch
                    checked={currentTemplate.copies_enabled || false}
                    onCheckedChange={(checked) => updateTemplateField('copies_enabled', checked)}
                  />
                </div>

                {currentTemplate.copies_enabled && (
                  <div className="space-y-2 pl-2 border-l-2 border-primary/30">
                    <div className="flex gap-2">
                      <Input
                        placeholder="Contoh: Dekan Fakultas Tarbiyah / Arsip BAAK..."
                        value={newCopyItem}
                        onChange={(e) => setNewCopyItem(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCopyItem();
                          }
                        }}
                        className="h-8 text-xs"
                      />
                      <Button size="sm" onClick={addCopyItem} className="h-8 text-xs gap-1">
                        <Plus className="h-3.5 w-3.5" /> Tambah
                      </Button>
                    </div>

                    <div className="space-y-1.5 border rounded-lg p-2.5 bg-slate-50 text-xs">
                      {currentTemplate.copies_list && currentTemplate.copies_list.length > 0 ? (
                        currentTemplate.copies_list.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between p-1 bg-white border rounded">
                            <span>{idx + 1}. {item}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-5 w-5 p-0 text-destructive"
                              onClick={() => removeCopyItem(idx)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        ))
                      ) : (
                        <p className="text-[11px] text-muted-foreground text-center py-1">Belum ada tembusan.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* ============================================================== */}
          {/* 5. PENEMPATAN TOMBOL CETAK                                     */}
          {/* ============================================================== */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                5. Penempatan Tombol Cetak di Aplikasi
              </CardTitle>
              <CardDescription className="text-xs">
                Tentukan di halaman mana saja tombol cetak dokumen ini akan aktif dan siapa saja role yang dapat mencetaknya.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <div className="p-3 bg-muted/40 border rounded-lg space-y-1.5">
                <Label className="text-xs font-semibold">Peruntukan Fitur Dokumen (Slot Sistem):</Label>
                <Select
                  value={currentTemplate.document_role || 'custom'}
                  onValueChange={(val: any) => updateTemplateField('document_role', val)}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue placeholder="Pilih peruntukan dokumen..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kartu_bimbingan_ta">Kartu Bimbingan Tugas Akhir (Slot Utama TA)</SelectItem>
                    <SelectItem value="surat_pengesahan_proposal">Surat Pengesahan Proposal TA (Slot Proposal)</SelectItem>
                    <SelectItem value="surat_pengesahan_tugas_akhir">Surat Pengesahan Tugas Akhir (Slot Naskah TA)</SelectItem>
                    <SelectItem value="krs">Kartu Rencana Studi / KRS (Slot Akademik)</SelectItem>
                    <SelectItem value="kartu_bimbingan_dpa">Kartu Bimbingan Akademik / DPA (Slot Perwalian)</SelectItem>
                    <SelectItem value="custom">Dokumen Kustom Mandiri</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  Mengatur agar tombol cetak pada halaman yang bersangkutan otomatis menggunakan format dokumen ini.
                </p>
              </div>

              {activeModule.placements.map((plc) => {
                const isChecked = (currentTemplate.placement_targets || []).includes(plc.id);
                return (
                  <div
                    key={plc.id}
                    onClick={() => togglePlacement(plc.id)}
                    className="flex items-center justify-between p-2.5 border rounded-lg hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{plc.label}</p>
                      <p className="text-[10px] text-muted-foreground">Lokasi: {plc.page} (Akses: {plc.targetRole})</p>
                    </div>
                    <Switch checked={isChecked} onCheckedChange={() => togglePlacement(plc.id)} />
                  </div>
                );
              })}
            </CardContent>
          </Card>

        </div>

        {/* RIGHT COLUMN (5 COLS): REAL-TIME LIVE SHEET PREVIEW */}
        <div className="lg:col-span-5 sticky top-6 space-y-4">
          <Card className="shadow-md border-primary/20">
            <CardHeader className="py-3 px-4 bg-muted/30 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xs font-bold flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Pratinjau Lembar Kertas
                </CardTitle>
                <CardDescription className="text-[10px]">
                  Skala simulasi: {docSettings.paper_size} ({currentTemplate.orientation || 'portrait'})
                </CardDescription>
              </div>
              <div className="flex items-center gap-1">
                <Badge variant="outline" className="text-[10px] font-semibold">
                  {docSettings.paper_size}
                </Badge>
                <Badge variant="secondary" className="text-[10px] font-semibold uppercase">
                  {currentTemplate.orientation || 'portrait'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-3 bg-muted/40 flex justify-center overflow-x-auto">
              {/* LEMBAR KERTAS FISIK SIMULASI */}
              <div
                className={`w-full bg-white text-slate-900 shadow-md rounded-sm border transition-all flex flex-col justify-between overflow-hidden ${
                  isPortrait ? 'max-w-[340px] aspect-[1/1.414]' : 'max-w-[480px] aspect-[1.414/1]'
                }`}
                style={{
                  paddingTop: `${Math.max(effectiveMarginTop / 3, 6)}px`,
                  paddingBottom: `${Math.max(effectiveMarginBottom / 3, 6)}px`,
                  paddingLeft: `${Math.max(effectiveMarginLeft / 3, 8)}px`,
                  paddingRight: `${Math.max(effectiveMarginRight / 3, 8)}px`,
                  fontFamily: currentTemplate.font_family && currentTemplate.font_family !== 'inherit'
                    ? `"${currentTemplate.font_family}", Times New Roman, Times, serif`
                    : undefined,
                }}
              >
                {/* 1. KOP SURAT */}
                {currentTemplate.show_kop && docSettings.header_mode !== 'none' && (
                  <div className="w-full mb-2 shrink-0">
                    {docSettings.header_mode === 'image' && miniHeaderBanner.imageUrl ? (
                      <div
                        className="w-full mb-1 overflow-hidden"
                        style={
                          miniHeaderBanner.fullBleed
                            ? {
                                marginTop: `-${Math.max(effectiveMarginTop / 3, 6)}px`,
                                marginLeft: `-${Math.max(effectiveMarginLeft / 3, 8)}px`,
                                marginRight: `-${Math.max(effectiveMarginRight / 3, 8)}px`,
                                width: `calc(100% + ${Math.max(effectiveMarginLeft / 3, 8) + Math.max(effectiveMarginRight / 3, 8)}px)`,
                              }
                            : undefined
                        }
                      >
                        <img
                          src={miniHeaderBanner.imageUrl}
                          alt="Kop"
                          className={`w-full block ${
                            miniHeaderBanner.heightMode === 'auto' ? 'h-auto' : 'object-cover object-top'
                          }`}
                          style={
                            miniHeaderBanner.heightMode === 'auto'
                              ? undefined
                              : { height: `${Math.round(miniHeaderBanner.heightMm * 1.3)}px` }
                          }
                        />
                      </div>
                    ) : (
                      <div className="w-full border-b-[1.5px] border-b-slate-900 pb-1 mb-1">
                        <div className="text-center leading-tight">
                          <p className="text-[7px] text-slate-700 font-medium">{docSettings.institution_line_1}</p>
                          <p className="text-[8px] font-bold text-slate-900">{docSettings.institution_line_2}</p>
                          <p className="text-[7px] font-semibold text-slate-800">
                            {docSettings.faculty_name} - {docSettings.program_name}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. AREA KONTEN DOKUMEN */}
                {(() => {
                  const isMiniPenilaianSidang =
                    currentTemplate.code === 'lembar_nilai_sidang' ||
                    currentTemplate.document_role === 'lembar_nilai_sidang';
                  const isMiniPenilaianSempro =
                    currentTemplate.code === 'lembar_nilai_sempro' ||
                    currentTemplate.document_role === 'lembar_nilai_sempro';
                  const isMiniPenilaian = isMiniPenilaianSidang || isMiniPenilaianSempro;
                  const isMiniQrEnabled =
                    docSettings.qr_code_enabled !== false && isDocumentQrEnabled(currentTemplate);
                  const miniQrPosition =
                    !currentTemplate.qr_position || currentTemplate.qr_position === 'inherit'
                      ? (docSettings.qr_code_position === 'footer' ? 'footer_left' : 'signature_side')
                      : currentTemplate.qr_position;

                  return (
                    <div className={`py-1 text-[7px] space-y-1.5 ${currentTemplate.signature_spacing === 'bottom' ? 'flex-1 flex flex-col justify-between' : 'w-full flex flex-col'}`}>
                      <div>
                        {/* Judul Dokumen */}
                        <div
                          className="text-center font-bold text-[8.5px] uppercase tracking-wide border-b pb-0.5 mb-1"
                          style={{ fontFamily: 'inherit' }}
                        >
                          {isMiniPenilaian ? 'FORMAT PENILAIAN' : interpolateVariables(currentTemplate.document_title || '', dummyContext)}
                        </div>
                        {!isMiniPenilaian && currentTemplate.document_subtitle && (
                          <div
                            className="text-center font-semibold text-[7px] tracking-normal text-slate-700 mb-1 whitespace-pre-line leading-tight"
                            style={{ fontFamily: 'inherit' }}
                          >
                            {interpolateVariables(currentTemplate.document_subtitle, dummyContext)}
                          </div>
                        )}

                        {/* Biodata Mahasiswa Mini */}
                        {isMiniPenilaian ? (
                          <div className="text-[6.5px] font-serif leading-tight text-slate-800 mb-1.5 space-y-0.5">
                            <div className="flex">
                              <span className="w-18 shrink-0">Nama Mahasiswa</span>
                              <span className="w-1.5 text-center">:</span>
                              <span className="flex-1 font-medium">{dummyContext.nama_mahasiswa || (isMiniPenilaianSempro ? 'Bagas Irawan' : 'Muhammad Zaid')}</span>
                            </div>
                            <div className="flex">
                              <span className="w-18 shrink-0">NIM</span>
                              <span className="w-1.5 text-center">:</span>
                              <span className="flex-1 font-medium">{dummyContext.nim || (isMiniPenilaianSempro ? '221.372.104' : '221.372.115')}</span>
                            </div>
                            <div className="flex">
                              <span className="w-18 shrink-0">Judul Tugas Akhir</span>
                              <span className="w-1.5 text-center">:</span>
                              <span className="flex-1 leading-tight line-clamp-2">{dummyContext.judul_tugas_akhir || (isMiniPenilaianSempro ? 'EFEKTIVITAS KOMBINASI FLASHCARD DAN TALKING STICK PADA SISWA KELAS V PUTRA MITQ JAMILURRAHMAN' : 'Implementasi Pembelajaran Nahwu Kelas VIII C Salafiyah Wustho...')}</span>
                            </div>
                          </div>
                        ) : currentTemplate.show_student_info ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5 text-[6.5px] text-slate-700 bg-slate-50 p-1.5 rounded border border-slate-200 mb-1.5">
                            {(currentTemplate.student_bio_fields && currentTemplate.student_bio_fields.length > 0
                              ? currentTemplate.student_bio_fields
                              : defaultStudentBioFields
                            ).map((field, idx) => {
                              const val = dummyContext[field.key] || dummyContext[field.key.replace('nama_mahasiswa', 'name')] || 'Data Contoh';
                              const isLong = String(val).length > 25;
                              return (
                                <div key={idx} className={`flex ${isLong ? 'col-span-1 sm:col-span-2' : ''}`}>
                                  <span className="w-16 font-medium text-slate-500 shrink-0 truncate">{field.label}</span>
                                  <span className="w-1.5 text-center shrink-0">:</span>
                                  <strong className="text-slate-900 flex-1 truncate">{val}</strong>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}

                        {/* Teks Narasi / Surat Keterangan */}
                        {!isMiniPenilaian && currentContentMode !== 'table_only' && currentTemplate.body_text_enabled !== false && previewBodyText && (
                          previewBodyText.includes('<') && previewBodyText.includes('>') ? (
                            <div
                              className="p-1.5 text-[6.5px] leading-relaxed text-slate-800 border-l-2 border-primary/40 bg-slate-50/50 mb-1.5 document-rich-content overflow-x-auto"
                              dangerouslySetInnerHTML={{
                                __html: DOMPurify.sanitize(previewBodyText, { ADD_ATTR: ['data-borderless', 'border', 'align'] }),
                              }}
                            />
                          ) : (
                            <div className="p-1 text-[6.5px] leading-relaxed text-slate-800 border-l-2 border-primary/40 bg-slate-50/50 mb-1.5 whitespace-pre-wrap">
                              {previewBodyText}
                            </div>
                          )
                        )}

                        {/* Tabel Data Dummy */}
                        {isMiniPenilaianSempro ? (
                          <div className="w-full text-[5.5px] font-serif text-slate-900 space-y-1">
                            <table className="w-full border-collapse border border-slate-900">
                              <thead>
                                <tr className="border-b border-slate-900 font-bold text-center">
                                  <th className="border border-slate-900 p-0.5 w-4">No</th>
                                  <th className="border border-slate-900 p-0.5">Kriteria Penilaian</th>
                                  <th className="border border-slate-900 p-0.5 w-7">Bobot</th>
                                  <th className="border border-slate-900 p-0.5 w-7">Nilai</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td className="border border-slate-900 p-0.5 text-center align-top">1</td>
                                  <td className="border border-slate-900 p-0.5 align-top">
                                    <div className="font-bold">PENDAHULUAN</div>
                                    <div className="text-[4.5px] text-slate-600 pl-1">- Ketajaman Perumusan Masalah...</div>
                                  </td>
                                  <td className="border border-slate-900 p-0.5 text-center">20</td>
                                  <td className="border border-slate-900 p-0.5 text-center font-mono font-medium">92</td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-900 p-0.5 text-center align-top">2</td>
                                  <td className="border border-slate-900 p-0.5 align-top">
                                    <div className="font-bold">TINJAUAN PUSTAKA</div>
                                    <div className="text-[4.5px] text-slate-600 pl-1">- Relevansi dengan Masalah...</div>
                                  </td>
                                  <td className="border border-slate-900 p-0.5 text-center">20</td>
                                  <td className="border border-slate-900 p-0.5 text-center font-mono font-medium">90</td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-900 p-0.5 text-center align-top">3</td>
                                  <td className="border border-slate-900 p-0.5 align-top">
                                    <div className="font-bold">METODOLOGI PENELITIAN</div>
                                    <div className="text-[4.5px] text-slate-600 pl-1">- Kesesuaian Rancangan...</div>
                                  </td>
                                  <td className="border border-slate-900 p-0.5 text-center">30</td>
                                  <td className="border border-slate-900 p-0.5 text-center font-mono font-medium">91</td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-900 p-0.5 text-center align-top">4</td>
                                  <td className="border border-slate-900 p-0.5 align-top">
                                    <div className="font-bold">LISAN</div>
                                    <div className="text-[4.5px] text-slate-600 pl-1">- Pemahaman Materi & Kelancaran...</div>
                                  </td>
                                  <td className="border border-slate-900 p-0.5 text-center">15</td>
                                  <td className="border border-slate-900 p-0.5 text-center font-mono font-medium">92</td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-900 p-0.5 text-center align-top">5</td>
                                  <td className="border border-slate-900 p-0.5 align-top">
                                    <div className="font-bold">UMUM</div>
                                    <div className="text-[4.5px] text-slate-600 pl-1">- Sistematika Proposal, Keterbacaan...</div>
                                  </td>
                                  <td className="border border-slate-900 p-0.5 text-center">15</td>
                                  <td className="border border-slate-900 p-0.5 text-center font-mono font-medium">90</td>
                                </tr>
                                <tr>
                                  <td colSpan={4} className="border border-slate-900 p-0.5">
                                    <div>Catatan Penguji :</div>
                                    <div className="h-3 text-[4.5px] text-slate-500 italic pl-1">Proposal sangat baik dan siap dilanjutkan.</div>
                                  </td>
                                </tr>
                              </tbody>
                            </table>

                            <div className="font-bold text-[5.5px] my-1">
                              Nilai Rata-rata akhir : 91 ( A )
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-1.5 text-[5px]">
                              {/* Skala Kiri */}
                              <div className="space-y-0.5 font-mono text-[4.5px] leading-tight">
                                <div><strong className="w-3 inline-block">A</strong> 91 – 100</div>
                                <div><strong className="w-3 inline-block">A-</strong> 81 – 90,99</div>
                                <div><strong className="w-3 inline-block">B+</strong> 71 – 80,99</div>
                                <div><strong className="w-3 inline-block">B</strong> 66 – 70,99</div>
                                <div><strong className="w-3 inline-block">C+</strong> 61 – 65,99</div>
                                <div><strong className="w-3 inline-block">D</strong> 46 – 60,99</div>
                                <div><strong className="w-3 inline-block">E</strong> 0 – 45,99</div>
                              </div>
                              {/* Pengesahan Kanan */}
                              <div className="flex flex-col items-center justify-between text-center min-h-[50px]">
                                <div>
                                  <p>{docSettings.default_city || 'Bantul'}, 25 December 2025</p>
                                  <p className="font-bold mt-0.5">Penguji</p>
                                </div>
                                <div className="border-b border-dotted border-slate-400 w-16 my-1"></div>
                                <p className="font-bold underline decoration-dotted">(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</p>
                                {isMiniQrEnabled && (
                                  <div className="self-end mt-1 h-3.5 w-3.5 border border-slate-400 flex items-center justify-center bg-white text-[3.5px] font-mono">
                                    QR
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : isMiniPenilaianSidang ? (
                          <div className="w-full text-[5.5px] font-serif text-slate-900 space-y-1">
                            <table className="w-full border-collapse border border-slate-900">
                              <thead>
                                <tr className="border-b border-slate-900 font-bold text-center">
                                  <th className="border border-slate-900 p-0.5 w-4">NO</th>
                                  <th className="border border-slate-900 p-0.5">KOMPONEN PENILAIAN</th>
                                  <th className="border border-slate-900 p-0.5 w-10">NILAI</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="font-bold bg-slate-50">
                                  <td className="border border-slate-900 p-0.5 text-center">A</td>
                                  <td className="border border-slate-900 p-0.5 font-bold uppercase">PENILAIAN DOKUMEN (7 Butir)</td>
                                  <td className="border border-slate-900 p-0.5"></td>
                                </tr>
                                <tr className="font-bold">
                                  <td colSpan={2} className="border border-slate-900 p-0.5 text-center font-bold">Rata-rata</td>
                                  <td className="border border-slate-900 p-0.5"></td>
                                </tr>
                                <tr className="font-bold bg-slate-50">
                                  <td className="border border-slate-900 p-0.5 text-center">B</td>
                                  <td className="border border-slate-900 p-0.5 font-bold uppercase">PENILAIAN UJIAN LISAN (6 Butir)</td>
                                  <td className="border border-slate-900 p-0.5"></td>
                                </tr>
                                <tr className="font-bold">
                                  <td colSpan={2} className="border border-slate-900 p-0.5 text-center font-bold">Rata-rata</td>
                                  <td className="border border-slate-900 p-0.5"></td>
                                </tr>
                                <tr className="font-bold">
                                  <td colSpan={2} className="border border-slate-900 p-0.5 text-center font-bold">Jumlah Rata-rata A & B</td>
                                  <td className="border border-slate-900 p-0.5"></td>
                                </tr>
                              </tbody>
                            </table>

                            <div className="font-bold text-[5.5px] my-1">
                              Nilai Rata-rata akhir : (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-1.5 text-[5px]">
                              {/* Skala Kiri */}
                              <div className="space-y-0.5 font-mono text-[4.5px] leading-tight">
                                <div><strong className="w-3 inline-block">A</strong> 91 – 100</div>
                                <div><strong className="w-3 inline-block">A-</strong> 81 – 90,99</div>
                                <div><strong className="w-3 inline-block">B+</strong> 71 – 80,99</div>
                                <div><strong className="w-3 inline-block">B</strong> 66 – 70,99</div>
                                <div><strong className="w-3 inline-block">C+</strong> 61 – 65,99</div>
                                <div><strong className="w-3 inline-block">D</strong> 46 – 60,99</div>
                                <div><strong className="w-3 inline-block">E</strong> 0 – 45,99</div>
                              </div>
                              {/* Pengesahan Kanan */}
                              <div className="flex flex-col items-center justify-between text-center min-h-[50px]">
                                <div>
                                  <p>{docSettings.default_city || 'Bantul'}, 22 Juni 2026</p>
                                  <p className="font-bold mt-0.5">Penguji 2</p>
                                </div>
                                <div className="border-b border-dotted border-slate-400 w-16 my-1"></div>
                                <p className="font-bold underline decoration-dotted">(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)</p>
                                {isMiniQrEnabled && (
                                  <div className="self-end mt-1 h-3.5 w-3.5 border border-slate-400 flex items-center justify-center bg-white text-[3.5px] font-mono">
                                    QR
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : currentContentMode !== 'text_only' && currentTemplate.table_enabled !== false ? (
                          <table className="w-full border-collapse border border-slate-300 text-[6px]">
                            <thead>
                              <tr className="bg-slate-100">
                                {(currentTemplate.columns || []).filter((c) => c.enabled !== false).map((c) => (
                                  <th key={c.id} className="border border-slate-300 p-0.5 text-center font-semibold">
                                    {c.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                {(currentTemplate.columns || []).filter((c) => c.enabled !== false).map((c) => (
                                  <td key={c.id} className="border border-slate-300 p-0.5 text-center text-slate-600">
                                    {getDummyValueForColumn(c.id, c.label)}
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        ) : null}

                        {/* Sub-Bab Catatan */}
                        {!isMiniPenilaian && currentTemplate.rules_note_enabled && currentTemplate.rules_note_text && (
                          <div className="mt-1.5 p-1 bg-slate-50 border border-slate-200 rounded text-[5.5px] text-slate-600">
                            <p className="font-bold text-slate-800">{currentTemplate.rules_note_title}</p>
                            <p className="truncate">{currentTemplate.rules_note_text}</p>
                          </div>
                        )}
                      </div>

                      {/* Pengesahan Tanda Tangan */}
                      {!isMiniPenilaian && (
                        <div className={
                          currentTemplate.signature_spacing === 'compact'
                            ? 'mt-1.5'
                            : currentTemplate.signature_spacing === 'spacious'
                            ? 'mt-4'
                            : currentTemplate.signature_spacing === 'bottom'
                            ? 'mt-auto'
                            : 'mt-2.5'
                        }>
                          {currentTemplate.show_signature_date !== false && docSettings.show_signature_date !== false && (
                            <div className="text-right text-[6px] text-slate-500 mb-0.5">
                              {docSettings.default_city || 'Bantul'}, 02 November 2026
                            </div>
                          )}
                          {(() => {
                            const enabledSigs = (currentTemplate.signatures || []).filter((s) => s.enabled);
                            const singleAlign = currentTemplate.single_signature_align || 'center';
                            const previewAlignClass =
                              enabledSigs.length === 1
                                ? (singleAlign === 'right' ? 'justify-end pr-2' : singleAlign === 'left' ? 'justify-start pl-2' : 'justify-center')
                                : 'justify-around';

                            if (enabledSigs.length === 0) {
                              return isMiniQrEnabled && miniQrPosition === 'signature_side' ? (
                                <div className="flex justify-start pt-1">
                                  <div className="inline-flex items-center justify-center p-0.5 rounded border border-slate-300 bg-white">
                                    <div className="h-4 w-4 border border-slate-400 flex items-center justify-center text-[4px] font-mono">QR</div>
                                  </div>
                                </div>
                              ) : null;
                            }

                            return (
                              <div className={`flex items-end gap-2 pt-0.5 text-center text-[6px] ${previewAlignClass}`}>
                                {isMiniQrEnabled && miniQrPosition === 'signature_side' && (
                                  <div className="flex flex-col items-center justify-center p-0.5 border border-slate-300 rounded bg-white self-center">
                                    <div className="h-4 w-4 border border-slate-400 flex items-center justify-center text-[4px] font-mono">QR</div>
                                  </div>
                                )}
                                {enabledSigs
                                  .slice(0, 3)
                                  .map((sig) => (
                                <div key={sig.id} className="flex flex-col items-center">
                                  {sig.signer_status && sig.signer_status !== 'pemohon' && (
                                    <span className="text-[5px] uppercase font-semibold text-slate-400">
                                      {sig.signer_status === 'mengetahui' ? 'Mengetahui,' : 'Menyetujui,'}
                                    </span>
                                  )}
                                  <p className="text-[5.5px] text-slate-700 font-medium whitespace-pre-line">
                                    {interpolateVariables(sig.role_label || '', dummyContext).replace(/,\s*$/, '')}
                                  </p>
                                  <div className="h-5 flex items-center justify-center font-serif text-[6px] italic text-slate-400">
                                    {sig.use_digital_signature ? (
                                      (sig.id === 'kaprodi' && docSettings.kaprodi_signature_url) ? (
                                        <img src={docSettings.kaprodi_signature_url} alt="TTD" className="max-h-4 max-w-full object-contain" />
                                      ) : (sig.id === 'dekan' && docSettings.dekan_signature_url) ? (
                                        <img src={docSettings.dekan_signature_url} alt="TTD" className="max-h-4 max-w-full object-contain" />
                                      ) : (
                                        <span className="text-[5px] text-emerald-600 font-sans font-semibold">✓ TTD Digital</span>
                                      )
                                    ) : (
                                      '(Ttd)'
                                    )}
                                  </div>
                                  <p className="font-semibold text-slate-800 underline">
                                    {sig.custom_name || (sig.id === 'kaprodi' ? docSettings.kaprodi_name || 'Dr. Fulan' : sig.id === 'dekan' ? docSettings.dekan_name || 'Prof. Dr. Ahmad' : 'Nama Pejabat')}
                                  </p>
                                </div>
                              ))}
                          </div>
                        );
                      })()}

                          {/* Tembusan Mini */}
                          {currentTemplate.copies_enabled && currentTemplate.copies_list && currentTemplate.copies_list.length > 0 && (
                            <div className="mt-1 pt-1 border-t text-[5px] text-slate-500">
                              <span className="font-semibold">Tembusan: </span>
                              <span>{currentTemplate.copies_list.join(', ')}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 2.b QR CODE BAWAH (Pojok Kiri Atas Footer / Pojok Kanan Bawah) */}
                {(() => {
                  const isMiniPenilaian =
                    currentTemplate.code === 'lembar_nilai_sidang' ||
                    currentTemplate.document_role === 'lembar_nilai_sidang' ||
                    currentTemplate.code === 'lembar_nilai_sempro' ||
                    currentTemplate.document_role === 'lembar_nilai_sempro';
                  const isMiniQrEnabled =
                    docSettings.qr_code_enabled !== false && isDocumentQrEnabled(currentTemplate);
                  const miniQrPosition =
                    !currentTemplate.qr_position || currentTemplate.qr_position === 'inherit'
                      ? (docSettings.qr_code_position === 'footer' ? 'footer_left' : 'signature_side')
                      : currentTemplate.qr_position;

                  if (isMiniPenilaian || !isMiniQrEnabled || (miniQrPosition !== 'footer_left' && miniQrPosition !== 'bottom_right')) {
                    return null;
                  }
                  return (
                    <div className={`mt-auto mb-1 flex items-end ${miniQrPosition === 'bottom_right' ? 'justify-end' : 'justify-start'}`}>
                      <div className="inline-flex items-center justify-center p-0.5 rounded border border-slate-300 bg-white">
                        <div className="h-4 w-4 border border-slate-400 flex items-center justify-center text-[4px] font-mono">QR</div>
                      </div>
                    </div>
                  );
                })()}

                {/* 3. FOOTER */}
                {docSettings.footer_enabled && currentTemplate.show_footer !== false && (
                  <div
                    className={`shrink-0 mt-auto overflow-hidden ${
                      docSettings.footer_mode === 'image' && miniFooterBanner.fullBleed
                        ? ''
                        : 'border-t border-slate-200 pt-0.5'
                    }`}
                    style={
                      docSettings.footer_mode === 'image' && miniFooterBanner.fullBleed
                        ? {
                            marginBottom: `-${Math.max(effectiveMarginBottom / 3, 6)}px`,
                            marginLeft: `-${Math.max(effectiveMarginLeft / 3, 8)}px`,
                            marginRight: `-${Math.max(effectiveMarginRight / 3, 8)}px`,
                            width: `calc(100% + ${Math.max(effectiveMarginLeft / 3, 8) + Math.max(effectiveMarginRight / 3, 8)}px)`,
                          }
                        : undefined
                    }
                  >
                    {docSettings.footer_mode === 'image' && miniFooterBanner.imageUrl ? (
                      <div className="relative w-full">
                        <img
                          src={miniFooterBanner.imageUrl}
                          alt="Footer"
                          className={`w-full block ${
                            miniFooterBanner.heightMode === 'auto' ? 'h-auto' : 'object-cover object-bottom'
                          }`}
                          style={
                            miniFooterBanner.heightMode === 'auto'
                              ? undefined
                              : { height: `${Math.round(miniFooterBanner.heightMm * 1.3)}px` }
                          }
                        />
                        {docSettings.show_page_number && (
                          <span className="absolute bottom-0.5 right-1 text-[4.5px] bg-white/80 px-1 rounded text-slate-600">
                            {docSettings.footer_watermark_text || 'Dokumen Sah Akademik'}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[5px] text-slate-500 flex justify-between items-center">
                        <p className="truncate max-w-[200px]">{docSettings.footer_text}</p>
                        {docSettings.show_page_number && <span>{docSettings.footer_watermark_text || 'Dokumen Sah Akademik'}</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="py-2.5 px-4 border-t flex flex-wrap justify-between items-center gap-2">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Info className="h-3 w-3" /> Pratinjau simulasi data modul {activeModule.name}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 gap-1"
                  onClick={() => setShowFullPreviewModal(true)}
                >
                  <Eye className="h-3 w-3" /> Pratinjau Penuh
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="text-xs h-7 gap-1 shadow-sm"
                  onClick={handleDirectTestPrint}
                >
                  <Printer className="h-3 w-3" /> Uji Cetak
                </Button>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* ELEMEN OFFSCREEN SKALA NYATA UNTUK EKSEKUSI LANGSUNG "UJI CETAK" */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none opacity-0 overflow-hidden" aria-hidden="true">
        <UniversalDocumentContainer
          containerId="admin-test-printable-document"
          templateCode={currentTemplate.code}
          templateOverride={currentTemplate}
          studentInfo={{
            name: dummyContext.nama_mahasiswa || (currentTemplate.code === 'berita_acara_sempro' ? 'Bagas Irawan' : 'Rizki Sanjaya'),
            nim: dummyContext.nim || (currentTemplate.code === 'berita_acara_sempro' ? '221.372.104' : '231.372.118'),
            program: dummyContext.program_studi || 'Pendidikan Bahasa Arab',
            sistem_kuliah: 'Reguler',
            semester: dummyContext.semester || 'VII',
            academic_year: '2026/2027',
          }}
          variables={dummyContext}
        />
      </div>

      {/* MODAL DIALOG PRATINJAU PENUH & UJI CETAK */}
      <Dialog open={showFullPreviewModal} onOpenChange={setShowFullPreviewModal}>
        <DialogContent className="max-w-5xl w-full p-0 max-h-[95vh] overflow-y-auto bg-transparent border-none shadow-none">
          <UniversalDocumentContainer
            containerId="admin-modal-printable-document"
            templateCode={currentTemplate.code}
            templateOverride={currentTemplate}
            onClose={() => setShowFullPreviewModal(false)}
            studentInfo={{
              name: dummyContext.nama_mahasiswa || (currentTemplate.code === 'berita_acara_sempro' ? 'Bagas Irawan' : 'Rizki Sanjaya'),
              nim: dummyContext.nim || (currentTemplate.code === 'berita_acara_sempro' ? '221.372.104' : '231.372.118'),
              program: dummyContext.program_studi || 'Pendidikan Bahasa Arab',
              sistem_kuliah: 'Reguler',
              semester: dummyContext.semester || 'VII',
              academic_year: '2026/2027',
            }}
            variables={dummyContext}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
