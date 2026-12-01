import React, { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  useDocumentSettings,
  DocumentLayoutSettings,
  defaultDocumentSettings,
  getEffectiveHeaderBannerConfig,
  getEffectiveFooterBannerConfig,
} from '@/lib/documentSettings';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  FileText,
  Printer,
  Upload, Download,
  Trash2,
  RotateCcw,
  Save,
  CheckCircle2,
  Eye,
  Sliders,
  Image as ImageIcon,
  Building,
  UserCheck,
  Maximize2,
  Info,
  QrCode,
  Smartphone,
  ShieldCheck,
  Scale,
  ExternalLink
} from 'lucide-react';
import { DocumentTemplateCustomizer } from './DocumentTemplateCustomizer';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { UniversalDocumentContainer } from '@/components/document/UniversalDocumentContainer';
import { printElementById } from '@/lib/printUtils';

export function DocumentSettingsTab() {
  const { user } = useAuth();
  const { settings, isLoading, updateSettings, isUpdating } = useDocumentSettings();
  const [form, setForm] = useState<DocumentLayoutSettings>(settings);
  const [activeMainTab, setActiveMainTab] = useState<'layout' | 'templates'>('layout');
  const [previewKopMode, setPreviewKopMode] = useState<'with_kop' | 'without_kop'>('with_kop');
  const [previewOrientation, setPreviewOrientation] = useState<'portrait' | 'landscape'>(settings.orientation || 'portrait');
  const [kopOrientationTab, setKopOrientationTab] = useState<'portrait' | 'landscape'>(settings.orientation || 'portrait');
  const [footerOrientationTab, setFooterOrientationTab] = useState<'portrait' | 'landscape'>(settings.orientation || 'portrait');
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Hidden File Input Refs
  const headerImageInputRef = useRef<HTMLInputElement | null>(null);
  const headerLandscapeInputRef = useRef<HTMLInputElement | null>(null);
  const logoLeftInputRef = useRef<HTMLInputElement | null>(null);
  const logoRightInputRef = useRef<HTMLInputElement | null>(null);
  const footerImageInputRef = useRef<HTMLInputElement | null>(null);
  const footerLandscapeInputRef = useRef<HTMLInputElement | null>(null);

  // Sync form when settings data loads
  useEffect(() => {
    if (settings) {
      setForm(settings);
      setPreviewOrientation(settings.orientation || 'portrait');
      setKopOrientationTab(settings.orientation || 'portrait');
      setFooterOrientationTab(settings.orientation || 'portrait');
    }
  }, [settings]);

  // Update field helper
  const updateField = <K extends keyof DocumentLayoutSettings>(key: K, value: DocumentLayoutSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Fetch daftar akun dosen untuk penugasan jabatan Kaprodi & Dekan (Skema B Tanda Tangan Digital)
  const { data: dosenList = [] } = useQuery({
    queryKey: ['dosen_list_for_doc_settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, nip, signature_url, paraf_url, role')
        .in('role', ['dosen', 'admin'])
        .order('full_name', { ascending: true });
      if (error) {
        console.warn('Error fetching dosen list for doc settings:', error);
        return [];
      }
      return data || [];
    },
  });

  const handleKaprodiSelect = (dosenId: string) => {
    if (dosenId === 'manual') {
      setForm((prev) => ({
        ...prev,
        kaprodi_profile_id: '',
      }));
      return;
    }
    const selected = dosenList.find((d) => d.id === dosenId);
    if (selected) {
      setForm((prev) => ({
        ...prev,
        kaprodi_profile_id: selected.id,
        kaprodi_name: selected.full_name || prev.kaprodi_name,
        kaprodi_nidn: selected.nip || prev.kaprodi_nidn,
        kaprodi_signature_url: selected.signature_url || '',
      }));
    }
  };

  const handleDekanSelect = (dosenId: string) => {
    if (dosenId === 'manual') {
      setForm((prev) => ({
        ...prev,
        dekan_profile_id: '',
      }));
      return;
    }
    const selected = dosenList.find((d) => d.id === dosenId);
    if (selected) {
      setForm((prev) => ({
        ...prev,
        dekan_profile_id: selected.id,
        dekan_name: selected.full_name || prev.dekan_name,
        dekan_nidn: selected.nip || prev.dekan_nidn,
        dekan_signature_url: selected.signature_url || '',
      }));
    }
  };

  // Image Upload Handler (Max 1 MB)
  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    fieldKey:
      | 'header_image_url'
      | 'header_image_url_landscape'
      | 'header_logo_left_url'
      | 'header_logo_right_url'
      | 'footer_image_url'
      | 'footer_image_url_landscape'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    e.target.value = '';

    const MAX_SIZE_MB = 1;
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      toast.error(`Ukuran file melebihi ${MAX_SIZE_MB} MB. Harap perkecil ukuran file gambar.`);
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Format gambar harus PNG, JPG, atau WebP.');
      return;
    }

    setUploadingField(fieldKey);
    try {
      const fileExt = file.name.split('.').pop() || 'png';
      const timestamp = Date.now();
      const filePath = `app/documents/${fieldKey}_${timestamp}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = `${urlData.publicUrl}?t=${timestamp}`;
      updateField(fieldKey, publicUrl);
      toast.success('Gambar berhasil diunggah');
    } catch (err: any) {
      toast.error('Gagal mengunggah gambar: ' + err.message);
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = () => {
    updateSettings(form);
  };

  const handleReset = () => {
    setForm(defaultDocumentSettings);
    toast.info('Form dikembalikan ke pengaturan default (belum disimpan)');
  };

  // Test Print simulation via isolated print iframe
  const handleTestPrint = async () => {
    toast.loading('Menyiapkan lembar uji cetak...', { id: 'test-print-kop' });
    const isWithoutKop = previewKopMode === 'without_kop';
    const topMargin = isWithoutKop ? (form.margin_top_without_kop ?? 20) : form.margin_top;
    const bottomMargin = isWithoutKop ? (form.margin_bottom_without_kop ?? form.margin_bottom) : form.margin_bottom;
    const leftMargin = isWithoutKop ? (form.margin_left_without_kop ?? form.margin_left) : form.margin_left;
    const rightMargin = isWithoutKop ? (form.margin_right_without_kop ?? form.margin_right) : form.margin_right;
    try {
      await printElementById('admin-kop-printable-sheet', {
        paperSize: form.paper_size,
        orientation: previewOrientation,
        marginTop: topMargin,
        marginBottom: bottomMargin,
        marginLeft: leftMargin,
        marginRight: rightMargin,
        title: `Uji Cetak Lembar - ${form.institution_line_1 || 'STITMA'}`,
      });
      toast.success('Dialog cetak berhasil dibuka.', { id: 'test-print-kop' });
    } catch (e) {
      console.error(e);
      toast.error('Gagal mencetak dokumen.', { id: 'test-print-kop' });
    }
  };

  if (isLoading) {
    return (
      <Card className="animate-pulse">
        <CardHeader>
          <div className="h-6 w-48 bg-muted rounded" />
          <div className="h-4 w-72 bg-muted rounded" />
        </CardHeader>
        <CardContent className="h-96" />
      </Card>
    );
  }

  // Calculate aspect ratio & active banners for preview
  const isA4 = form.paper_size === 'A4';
  const isPreviewPortrait = previewOrientation === 'portrait';
  // A4: 210 x 297 (ratio: 1 : 1.414)
  // F4: 215 x 330 (ratio: 1 : 1.535)
  const ratioStyle = isPreviewPortrait
    ? isA4 ? 'aspect-[210/297]' : 'aspect-[215/330]'
    : isA4 ? 'aspect-[297/210]' : 'aspect-[330/215]';

  const previewHeaderBanner = getEffectiveHeaderBannerConfig(form, previewOrientation);
  const previewFooterBanner = getEffectiveFooterBannerConfig(form, previewOrientation);
  // Skala mm ke px di pratinjau kartu kertas (lebar ~360px: portrait 210mm -> ~1.5x, landscape 297mm -> ~1.2x)
  const previewMmScale = isPreviewPortrait ? 1.4 : 1.15;

  return (
    <div className="space-y-6">
      {/* Header Info Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Pengaturan Lembar Dokumen & Kop Surat
              </CardTitle>
              <CardDescription>
                Atur format lembar kertas (A4/F4), kop surat instansi, margin, dan footer untuk seluruh dokumen resmi aplikasi.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleReset} disabled={isUpdating}>
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Default
              </Button>
              <Button size="sm" onClick={handleSave} disabled={isUpdating}>
                <Save className="h-4 w-4 mr-1.5" />
                {isUpdating ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Sub-Navigasi Pengaturan Dokumen */}
      <Tabs value={activeMainTab} onValueChange={(val) => setActiveMainTab(val as any)} className="w-full">
        <TabsList className="grid grid-cols-2 max-w-md bg-muted p-1">
          <TabsTrigger value="layout" className="text-xs font-semibold py-2">
            <Sliders className="h-4 w-4 mr-1.5" />
            1. Format Lembar & Kop Surat
          </TabsTrigger>
          <TabsTrigger value="templates" className="text-xs font-semibold py-2">
            <FileText className="h-4 w-4 mr-1.5" />
            2. Kustomisasi Dokumen & Kolom
          </TabsTrigger>
        </TabsList>

        <TabsContent value="layout" className="mt-4">
          <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* PANEL KIRI: FORM PENGATURAN (7 Kolom) */}
        <div className="lg:col-span-7 space-y-6">
          <Tabs defaultValue="kertas" className="w-full">
            <TabsList className="grid grid-cols-4 w-full h-auto p-1 bg-muted">
              <TabsTrigger value="kertas" className="text-xs py-2">
                <Sliders className="h-3.5 w-3.5 mr-1 hidden sm:inline" /> Kertas & Margin
              </TabsTrigger>
              <TabsTrigger value="kop" className="text-xs py-2">
                <Building className="h-3.5 w-3.5 mr-1 hidden sm:inline" /> Kop Surat
              </TabsTrigger>
              <TabsTrigger value="footer" className="text-xs py-2">
                <FileText className="h-3.5 w-3.5 mr-1 hidden sm:inline" /> Footer
              </TabsTrigger>
              <TabsTrigger value="pejabat" className="text-xs py-2">
                <UserCheck className="h-3.5 w-3.5 mr-1 hidden sm:inline" /> Pengesahan
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: KERTAS & MARGIN */}
            <TabsContent value="kertas" className="space-y-4 pt-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Ukuran Kertas & Orientasi</CardTitle>
                  <CardDescription className="text-xs">
                    Pilih ukuran standar cetak dokumen yang berlaku di kampus Anda.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Paper Size */}
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Ukuran Kertas</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        type="button"
                        variant={form.paper_size === 'A4' ? 'default' : 'outline'}
                        className="h-auto py-3 flex flex-col items-start gap-1 justify-start text-left"
                        onClick={() => updateField('paper_size', 'A4')}
                      >
                        <div className="font-semibold text-sm flex items-center justify-between w-full">
                          A4
                          {form.paper_size === 'A4' && <CheckCircle2 className="h-4 w-4" />}
                        </div>
                        <span className="text-[11px] opacity-80 font-normal">210 × 297 mm (Standar Umum)</span>
                      </Button>

                      <Button
                        type="button"
                        variant={form.paper_size === 'F4' ? 'default' : 'outline'}
                        className="h-auto py-3 flex flex-col items-start gap-1 justify-start text-left"
                        onClick={() => updateField('paper_size', 'F4')}
                      >
                        <div className="font-semibold text-sm flex items-center justify-between w-full">
                          F4 / Folio
                          {form.paper_size === 'F4' && <CheckCircle2 className="h-4 w-4" />}
                        </div>
                        <span className="text-[11px] opacity-80 font-normal">215 × 330 mm (Standar Berkas RI)</span>
                      </Button>
                    </div>
                  </div>

                  {/* Orientation */}
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Orientasi Halaman Default</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        type="button"
                        variant={form.orientation === 'portrait' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => {
                          updateField('orientation', 'portrait');
                          setPreviewOrientation('portrait');
                          setKopOrientationTab('portrait');
                          setFooterOrientationTab('portrait');
                        }}
                      >
                        Portrait (Tegak)
                      </Button>
                      <Button
                        type="button"
                        variant={form.orientation === 'landscape' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => {
                          updateField('orientation', 'landscape');
                          setPreviewOrientation('landscape');
                          setKopOrientationTab('landscape');
                          setFooterOrientationTab('landscape');
                        }}
                      >
                        Landscape (Mendatar)
                      </Button>
                    </div>
                  </div>

                  {/* Margins */}
                  <div className="space-y-4 pt-3 border-t">
                    <div>
                      <Label className="text-xs font-semibold flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        Margin Dokumen Standar (Dengan Kop Surat)
                      </Label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Batas tepi kertas untuk dokumen yang menggunakan kop surat resmi (1 cm = 10 mm).
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Atas (Top)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_top}
                            onChange={(e) => updateField('margin_top', Number(e.target.value) || 0)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Bawah (Bottom)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_bottom}
                            onChange={(e) => updateField('margin_bottom', Number(e.target.value) || 0)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Kiri (Left - Jilid)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_left}
                            onChange={(e) => updateField('margin_left', Number(e.target.value) || 0)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Kanan (Right)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_right}
                            onChange={(e) => updateField('margin_right', Number(e.target.value) || 0)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Margin Khusus Tanpa Kop Surat */}
                    <div className="p-3.5 bg-amber-50/70 border border-amber-200/90 rounded-lg space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                            <Sliders className="h-3.5 w-3.5 text-amber-700" />
                            Margin Dokumen Tanpa Kop Surat (Nota Dinas / Pengesahan)
                          </Label>
                          <span className="text-[10px] bg-amber-200/70 text-amber-900 px-1.5 py-0.5 rounded font-medium">
                            Otomatis
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed">
                          Diterapkan otomatis ketika dokumen tidak menggunakan kop surat, sehingga judul dokumen (seperti Nota Dinas) tidak terlalu jauh turun ke bawah.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-700 font-medium">Atas (Top Tanpa Kop)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_top_without_kop ?? 20}
                            onChange={(e) => updateField('margin_top_without_kop', Number(e.target.value) || 0)}
                            className="bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-700 font-medium">Bawah (Bottom)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_bottom_without_kop ?? form.margin_bottom}
                            onChange={(e) => updateField('margin_bottom_without_kop', Number(e.target.value) || 0)}
                            className="bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-700 font-medium">Kiri (Left - Jilid)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_left_without_kop ?? form.margin_left}
                            onChange={(e) => updateField('margin_left_without_kop', Number(e.target.value) || 0)}
                            className="bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-700 font-medium">Kanan (Right)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={form.margin_right_without_kop ?? form.margin_right}
                            onChange={(e) => updateField('margin_right_without_kop', Number(e.target.value) || 0)}
                            className="bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 2: KOP SURAT (HEADER) */}
            <TabsContent value="kop" className="space-y-4 pt-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Format Kop Surat (Header)</CardTitle>
                  <CardDescription className="text-xs">
                    Pilih apakah kop surat dibuat dari teks + logo atau gambar banner yang telah didesain dari percetakan.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Header Mode Radio */}
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      type="button"
                      variant={form.header_mode === 'text' ? 'default' : 'outline'}
                      className="text-xs h-auto py-2.5 flex-col gap-1"
                      onClick={() => updateField('header_mode', 'text')}
                    >
                      <Building className="h-4 w-4" />
                      Logo & Teks
                    </Button>
                    <Button
                      type="button"
                      variant={form.header_mode === 'image' ? 'default' : 'outline'}
                      className="text-xs h-auto py-2.5 flex-col gap-1"
                      onClick={() => updateField('header_mode', 'image')}
                    >
                      <ImageIcon className="h-4 w-4" />
                      Gambar Banner
                    </Button>
                    <Button
                      type="button"
                      variant={form.header_mode === 'none' ? 'default' : 'outline'}
                      className="text-xs h-auto py-2.5 flex-col gap-1"
                      onClick={() => updateField('header_mode', 'none')}
                    >
                      <FileText className="h-4 w-4" />
                      Kertas Pracetak
                    </Button>
                  </div>

                  {/* MODE 1: LOGO & TEKS */}
                  {previewKopMode !== 'without_kop' && form.header_mode === 'text' && (
                    <div className="space-y-3 pt-2">
                      {/* Logo Uploads */}
                      <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg border">
                        {/* Logo Kiri */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Logo Kiri (Utama)</Label>
                          <div className="flex items-center gap-2">
                            {form.header_logo_left_url ? (
                              <img
                                src={form.header_logo_left_url}
                                alt="Logo Kiri"
                                className="h-10 w-10 object-contain rounded border bg-white p-1"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded border border-dashed flex items-center justify-center text-muted-foreground text-xs">
                                Logo
                              </div>
                            )}
                            <div className="flex gap-1">
                              <input
                                ref={logoLeftInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, 'header_logo_left_url')}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="text-xs h-8"
                                disabled={uploadingField === 'header_logo_left_url'}
                                onClick={() => logoLeftInputRef.current?.click()}
                              >
                                <Upload className="h-3 w-3 mr-1" />
                                {form.header_logo_left_url ? 'Ganti' : 'Upload'}
                              </Button>
                              {form.header_logo_left_url && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-destructive"
                                  onClick={() => updateField('header_logo_left_url', '')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Logo Kanan (Opsional) */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Logo Kanan (Opsional)</Label>
                          <div className="flex items-center gap-2">
                            {form.header_logo_right_url ? (
                              <img
                                src={form.header_logo_right_url}
                                alt="Logo Kanan"
                                className="h-10 w-10 object-contain rounded border bg-white p-1"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded border border-dashed flex items-center justify-center text-muted-foreground text-xs">
                                Logo
                              </div>
                            )}
                            <div className="flex gap-1">
                              <input
                                ref={logoRightInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, 'header_logo_right_url')}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="text-xs h-8"
                                disabled={uploadingField === 'header_logo_right_url'}
                                onClick={() => logoRightInputRef.current?.click()}
                              >
                                <Upload className="h-3 w-3 mr-1" />
                                {form.header_logo_right_url ? 'Ganti' : 'Upload'}
                              </Button>
                              {form.header_logo_right_url && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-destructive"
                                  onClick={() => updateField('header_logo_right_url', '')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Text Fields */}
                      <div className="space-y-2">
                        <Label className="text-xs">Baris 1 (Yayasan / Lembaga Induk / Kementerian)</Label>
                        <Input
                          value={form.institution_line_1}
                          onChange={(e) => updateField('institution_line_1', e.target.value)}
                          placeholder="Contoh: YAYASAN WAKAF PONDOK MODERN GONTOR"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label className="text-xs">Baris 2 (Nama Universitas / Perguruan Tinggi)</Label>
                        <Input
                          value={form.institution_line_2}
                          onChange={(e) => updateField('institution_line_2', e.target.value)}
                          placeholder="Contoh: UNIVERSITAS DARUSSALAM GONTOR"
                          className="font-bold"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Nama Fakultas</Label>
                          <Input
                            value={form.faculty_name}
                            onChange={(e) => updateField('faculty_name', e.target.value)}
                            placeholder="Contoh: FAKULTAS TARBIYAH"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Nama Program Studi</Label>
                          <Input
                            value={form.program_name}
                            onChange={(e) => updateField('program_name', e.target.value)}
                            placeholder="Contoh: PENDIDIKAN BAHASA ARAB"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Alamat Kampus</Label>
                        <Input
                          value={form.address_line}
                          onChange={(e) => updateField('address_line', e.target.value)}
                          placeholder="Jl. Raya Siman Km. 6, Ponorogo, Jawa Timur 63471"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Kontak, Email, & Website</Label>
                        <Input
                          value={form.contact_line}
                          onChange={(e) => updateField('contact_line', e.target.value)}
                          placeholder="Telp: (0352) 483762 | Email: pba@unida.gontor.ac.id | Web: unida.gontor.ac.id"
                        />
                      </div>
                    </div>
                  )}

                  {/* MODE 2: GAMBAR BANNER PENUH (TERPISAH PORTRAIT & LANDSCAPE) */}
                  {form.header_mode === 'image' && (() => {
                    const isKopLandscape = kopOrientationTab === 'landscape';
                    const kopUrlKey = isKopLandscape ? 'header_image_url_landscape' : 'header_image_url';
                    const kopFullBleedKey = isKopLandscape ? 'header_image_full_bleed_landscape' : 'header_image_full_bleed';
                    const kopHeightModeKey = isKopLandscape ? 'header_image_height_mode_landscape' : 'header_image_height_mode';
                    const kopHeightMmKey = isKopLandscape ? 'header_image_height_mm_landscape' : 'header_image_height_mm';

                    const specificUrl = isKopLandscape ? (form.header_image_url_landscape || '') : form.header_image_url;
                    const displayUrl = specificUrl || (isKopLandscape ? form.header_image_url : '');
                    const activeFullBleed = isKopLandscape
                      ? (form.header_image_full_bleed_landscape ?? form.header_image_full_bleed ?? true)
                      : (form.header_image_full_bleed ?? true);
                    const activeHeightMode = isKopLandscape
                      ? (form.header_image_height_mode_landscape ?? form.header_image_height_mode ?? 'custom')
                      : (form.header_image_height_mode ?? 'custom');
                    const activeHeightMm = isKopLandscape
                      ? (form.header_image_height_mm_landscape ?? 28)
                      : (form.header_image_height_mm ?? 35);
                    const activeInputRef = isKopLandscape ? headerLandscapeInputRef : headerImageInputRef;

                    return (
                      <div className="space-y-3 pt-2">
                        {/* Switcher Ukuran Portrait vs Landscape */}
                        <div className="grid grid-cols-2 gap-1.5 bg-muted p-1 rounded-lg">
                          <Button
                            type="button"
                            size="sm"
                            variant={!isKopLandscape ? 'default' : 'ghost'}
                            className="h-8 text-xs justify-between px-2.5"
                            onClick={() => {
                              setKopOrientationTab('portrait');
                              setPreviewOrientation('portrait');
                            }}
                          >
                            <span>Kop Portrait (Tegak)</span>
                            {form.header_image_url && (
                              <Badge variant={!isKopLandscape ? 'secondary' : 'outline'} className="text-[9px] px-1.5 py-0 ml-1">
                                Ada
                              </Badge>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={isKopLandscape ? 'default' : 'ghost'}
                            className="h-8 text-xs justify-between px-2.5"
                            onClick={() => {
                              setKopOrientationTab('landscape');
                              setPreviewOrientation('landscape');
                            }}
                          >
                            <span>Kop Landscape (Mendatar)</span>
                            <Badge variant={isKopLandscape ? 'secondary' : 'outline'} className="text-[9px] px-1.5 py-0 ml-1">
                              {form.header_image_url_landscape ? 'Khusus' : 'Ikut Portrait'}
                            </Badge>
                          </Button>
                        </div>

                        <div className="p-4 border-2 border-dashed rounded-lg text-center space-y-3">
                          {isKopLandscape && !specificUrl && (
                            <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px] text-left leading-relaxed">
                              <strong>Banner Khusus Landscape Belum Diunggah.</strong> Saat ini dokumen Landscape otomatis memakai gambar Portrait sebagai cadangan. Anda dapat mengunggah banner berasio lebar (297/330 mm) atau mengatur tinggi khusus Landscape di bawah ini.
                            </div>
                          )}

                          {displayUrl ? (
                            <div className="space-y-3">
                              <div className="border rounded bg-slate-100 p-1 overflow-hidden">
                                <img
                                  src={displayUrl}
                                  alt={isKopLandscape ? 'Kop Banner Landscape' : 'Kop Banner Portrait'}
                                  className={`w-full block ${
                                    activeHeightMode === 'auto'
                                      ? 'h-auto max-h-36 object-contain mx-auto'
                                      : 'object-cover object-top'
                                  }`}
                                  style={
                                    activeHeightMode === 'auto'
                                      ? undefined
                                      : { height: `${Math.round(activeHeightMm * (isKopLandscape ? 1.8 : 2.2))}px` }
                                  }
                                />
                              </div>
                              <div className="flex flex-wrap justify-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={uploadingField === kopUrlKey}
                                  onClick={() => activeInputRef.current?.click()}
                                >
                                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                                  {specificUrl ? 'Ganti Banner' : 'Unggah Banner Landscape'}
                                </Button>
                                {specificUrl && (
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => updateField(kopUrlKey, '')}
                                  >
                                    Hapus
                                  </Button>
                                )}
                              </div>

                              {/* PENGATURAN LEBAR & TINGGI BANNER */}
                              <div className="bg-slate-50 border rounded-lg p-3 text-left space-y-3 mt-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                  <div>
                                    <Label className="text-xs font-semibold">
                                      Lebar Banner Kop ({isKopLandscape ? 'Landscape' : 'Portrait'})
                                    </Label>
                                    <p className="text-[11px] text-muted-foreground">Bentang kop terhadap batas kertas</p>
                                  </div>
                                  <div className="flex items-center gap-1 bg-muted p-0.5 rounded text-xs shrink-0">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={activeFullBleed ? 'default' : 'ghost'}
                                      className="h-6 text-[11px] px-2"
                                      onClick={() => updateField(kopFullBleedKey, true)}
                                    >
                                      Penuh Kertas (Edge-to-Edge)
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={!activeFullBleed ? 'default' : 'ghost'}
                                      className="h-6 text-[11px] px-2"
                                      onClick={() => updateField(kopFullBleedKey, false)}
                                    >
                                      Di Dalam Margin
                                    </Button>
                                  </div>
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-t pt-2.5">
                                  <div>
                                    <Label className="text-xs font-semibold">
                                      Ketinggian Kop ({isKopLandscape ? 'Landscape' : 'Portrait'})
                                    </Label>
                                    <p className="text-[11px] text-muted-foreground">Penyesuaian tinggi area kop surat</p>
                                  </div>
                                  <div className="flex items-center gap-1 bg-muted p-0.5 rounded text-xs shrink-0">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={activeHeightMode === 'custom' ? 'default' : 'ghost'}
                                      className="h-6 text-[11px] px-2"
                                      onClick={() => updateField(kopHeightModeKey, 'custom')}
                                    >
                                      Atur Tinggi (Presisi mm)
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={activeHeightMode === 'auto' ? 'default' : 'ghost'}
                                      className="h-6 text-[11px] px-2"
                                      onClick={() => updateField(kopHeightModeKey, 'auto')}
                                    >
                                      Otomatis (Rasio Asli)
                                    </Button>
                                  </div>
                                </div>

                                {activeHeightMode === 'custom' && (
                                  <div className="space-y-1.5 pt-1 border-t">
                                    <div className="flex justify-between items-center text-xs">
                                      <span className="text-muted-foreground font-medium">
                                        Tinggi Area Kop {isKopLandscape ? 'Landscape' : 'Portrait'}:
                                      </span>
                                      <span className="font-bold text-primary">{activeHeightMm} mm</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <input
                                        type="range"
                                        min={12}
                                        max={60}
                                        step={1}
                                        value={activeHeightMm}
                                        onChange={(e) => updateField(kopHeightMmKey, Number(e.target.value))}
                                        className="flex-1 accent-primary"
                                      />
                                      <Input
                                        type="number"
                                        className="w-16 h-7 text-xs text-center"
                                        min={12}
                                        max={80}
                                        value={activeHeightMm}
                                        onChange={(e) => updateField(kopHeightMmKey, Math.max(12, Math.min(80, Number(e.target.value) || (isKopLandscape ? 28 : 35))))}
                                      />
                                      <span className="text-xs text-muted-foreground">mm</span>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                                      💡 <em>Ukuran {isKopLandscape ? 'Landscape (lebar 297/330 mm)' : 'Portrait (lebar 210/215 mm)'} diterapkan otomatis sesuai orientasi lembar dokumen.</em>
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="py-6 space-y-2">
                              <ImageIcon className="h-10 w-10 text-muted-foreground mx-auto" />
                              <p className="text-xs text-muted-foreground">
                                Upload berkas gambar kop surat resmi {isKopLandscape ? 'ukuran Landscape (lebar)' : 'ukuran Portrait (tegak)'} beresolusi tinggi (Maks. 1 MB).
                              </p>
                              <Button
                                type="button"
                                size="sm"
                                disabled={uploadingField === kopUrlKey}
                                onClick={() => activeInputRef.current?.click()}
                              >
                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                                Unggah Gambar Kop {isKopLandscape ? 'Landscape' : 'Portrait'}
                              </Button>
                            </div>
                          )}
                          <input
                            ref={headerImageInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleImageUpload(e, 'header_image_url')}
                          />
                          <input
                            ref={headerLandscapeInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleImageUpload(e, 'header_image_url_landscape')}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* MODE 3: KERTAS PRACETAK */}
                  {form.header_mode === 'none' && (
                    <div className="p-4 bg-muted/50 rounded-lg text-xs text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground">Mode Kertas Pracetak Aktif</p>
                      <p>
                        Sistem tidak akan mencetak kop surat di layar/file, melainkan hanya menyisakan ruang margin atas (Top Margin)
                        agar cocok saat dimasukkan ke printer berisi kertas fisik yang sudah memiliki kop dari percetakan.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 3: FOOTER */}
            <TabsContent value="footer" className="space-y-4 pt-3">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base">Catatan Kaki (Footer)</CardTitle>
                      <CardDescription className="text-xs">
                        Teks atau banner penutup di bagian bawah setiap lembar dokumen.
                      </CardDescription>
                    </div>
                    <Switch
                      checked={form.footer_enabled}
                      onCheckedChange={(checked) => updateField('footer_enabled', checked)}
                    />
                  </div>
                </CardHeader>
                {form.footer_enabled && (
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={form.footer_mode === 'text' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => updateField('footer_mode', 'text')}
                      >
                        Teks Catatan
                      </Button>
                      <Button
                        type="button"
                        variant={form.footer_mode === 'image' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => updateField('footer_mode', 'image')}
                      >
                        Banner Gambar
                      </Button>
                    </div>

                    {form.footer_mode === 'text' ? (
                      <div className="space-y-2">
                        <Label className="text-xs">Teks Catatan Kaki / Disclaimer</Label>
                        <Textarea
                          rows={3}
                          value={form.footer_text}
                          onChange={(e) => updateField('footer_text', e.target.value)}
                          placeholder="Dokumen ini diterbitkan secara sah melalui Sistem Informasi Akademik..."
                        />
                      </div>
                    ) : (() => {
                      const isFooterLandscape = footerOrientationTab === 'landscape';
                      const footerUrlKey = isFooterLandscape ? 'footer_image_url_landscape' : 'footer_image_url';
                      const footerFullBleedKey = isFooterLandscape ? 'footer_image_full_bleed_landscape' : 'footer_image_full_bleed';
                      const footerHeightModeKey = isFooterLandscape ? 'footer_image_height_mode_landscape' : 'footer_image_height_mode';
                      const footerHeightMmKey = isFooterLandscape ? 'footer_image_height_mm_landscape' : 'footer_image_height_mm';

                      const specificUrl = isFooterLandscape ? (form.footer_image_url_landscape || '') : form.footer_image_url;
                      const displayUrl = specificUrl || (isFooterLandscape ? form.footer_image_url : '');
                      const activeFullBleed = isFooterLandscape
                        ? (form.footer_image_full_bleed_landscape ?? form.footer_image_full_bleed ?? true)
                        : (form.footer_image_full_bleed ?? true);
                      const activeHeightMode = isFooterLandscape
                        ? (form.footer_image_height_mode_landscape ?? form.footer_image_height_mode ?? 'custom')
                        : (form.footer_image_height_mode ?? 'custom');
                      const activeHeightMm = isFooterLandscape
                        ? (form.footer_image_height_mm_landscape ?? 16)
                        : (form.footer_image_height_mm ?? 20);
                      const activeInputRef = isFooterLandscape ? footerLandscapeInputRef : footerImageInputRef;

                      return (
                        <div className="space-y-3">
                          {/* Switcher Ukuran Portrait vs Landscape */}
                          <div className="grid grid-cols-2 gap-1.5 bg-muted p-1 rounded-lg">
                            <Button
                              type="button"
                              size="sm"
                              variant={!isFooterLandscape ? 'default' : 'ghost'}
                              className="h-8 text-xs justify-between px-2.5"
                              onClick={() => {
                                setFooterOrientationTab('portrait');
                                setPreviewOrientation('portrait');
                              }}
                            >
                              <span>Footer Portrait (Tegak)</span>
                              {form.footer_image_url && (
                                <Badge variant={!isFooterLandscape ? 'secondary' : 'outline'} className="text-[9px] px-1.5 py-0 ml-1">
                                  Ada
                                </Badge>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={isFooterLandscape ? 'default' : 'ghost'}
                              className="h-8 text-xs justify-between px-2.5"
                              onClick={() => {
                                setFooterOrientationTab('landscape');
                                setPreviewOrientation('landscape');
                              }}
                            >
                              <span>Footer Landscape (Mendatar)</span>
                              <Badge variant={isFooterLandscape ? 'secondary' : 'outline'} className="text-[9px] px-1.5 py-0 ml-1">
                                {form.footer_image_url_landscape ? 'Khusus' : 'Ikut Portrait'}
                              </Badge>
                            </Button>
                          </div>

                          <div className="p-3 border rounded text-center space-y-3">
                            {isFooterLandscape && !specificUrl && (
                              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px] text-left leading-relaxed">
                                <strong>Banner Footer Khusus Landscape Belum Diunggah.</strong> Saat ini dokumen Landscape otomatis memakai banner Footer Portrait sebagai cadangan. Anda dapat mengunggah banner berasio lebar (297/330 mm) atau mengatur tinggi khusus Landscape di bawah ini.
                              </div>
                            )}

                            {displayUrl ? (
                              <div className="space-y-3">
                                <div className="border rounded bg-slate-100 p-1 overflow-hidden">
                                  <img
                                    src={displayUrl}
                                    alt={isFooterLandscape ? 'Footer Banner Landscape' : 'Footer Banner Portrait'}
                                    className={`w-full block ${
                                      activeHeightMode === 'auto'
                                        ? 'h-auto max-h-24 object-contain mx-auto'
                                        : 'object-cover object-bottom'
                                    }`}
                                    style={
                                      activeHeightMode === 'auto'
                                        ? undefined
                                        : { height: `${Math.round(activeHeightMm * (isFooterLandscape ? 1.8 : 2.2))}px` }
                                    }
                                  />
                                </div>
                                <div className="flex flex-wrap justify-center gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={uploadingField === footerUrlKey}
                                    onClick={() => activeInputRef.current?.click()}
                                  >
                                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                                    {specificUrl ? 'Ganti Banner' : 'Unggah Banner Landscape'}
                                  </Button>
                                  {specificUrl && (
                                    <Button
                                      type="button"
                                      variant="destructive"
                                      size="sm"
                                      onClick={() => updateField(footerUrlKey, '')}
                                    >
                                      Hapus
                                    </Button>
                                  )}
                                </div>

                                {/* PENGATURAN LEBAR & TINGGI FOOTER */}
                                <div className="bg-slate-50 border rounded-lg p-3 text-left space-y-3 mt-3">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                    <div>
                                      <Label className="text-xs font-semibold">
                                        Lebar Banner Footer ({isFooterLandscape ? 'Landscape' : 'Portrait'})
                                      </Label>
                                      <p className="text-[11px] text-muted-foreground">Bentang banner terhadap batas kertas</p>
                                    </div>
                                    <div className="flex items-center gap-1 bg-muted p-0.5 rounded text-xs shrink-0">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={activeFullBleed ? 'default' : 'ghost'}
                                        className="h-6 text-[11px] px-2"
                                        onClick={() => updateField(footerFullBleedKey, true)}
                                      >
                                        Penuh Kertas (Edge-to-Edge)
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={!activeFullBleed ? 'default' : 'ghost'}
                                        className="h-6 text-[11px] px-2"
                                        onClick={() => updateField(footerFullBleedKey, false)}
                                      >
                                        Di Dalam Margin
                                      </Button>
                                    </div>
                                  </div>

                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-t pt-2.5">
                                    <div>
                                      <Label className="text-xs font-semibold">
                                        Ketinggian Footer ({isFooterLandscape ? 'Landscape' : 'Portrait'})
                                      </Label>
                                      <p className="text-[11px] text-muted-foreground">Penyesuaian tinggi area footer</p>
                                    </div>
                                    <div className="flex items-center gap-1 bg-muted p-0.5 rounded text-xs shrink-0">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={activeHeightMode === 'custom' ? 'default' : 'ghost'}
                                        className="h-6 text-[11px] px-2"
                                        onClick={() => updateField(footerHeightModeKey, 'custom')}
                                      >
                                        Atur Tinggi (Presisi mm)
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={activeHeightMode === 'auto' ? 'default' : 'ghost'}
                                        className="h-6 text-[11px] px-2"
                                        onClick={() => updateField(footerHeightModeKey, 'auto')}
                                      >
                                        Otomatis (Rasio Asli)
                                      </Button>
                                    </div>
                                  </div>

                                  {activeHeightMode === 'custom' && (
                                    <div className="space-y-1.5 pt-1 border-t">
                                      <div className="flex justify-between items-center text-xs">
                                        <span className="text-muted-foreground font-medium">
                                          Tinggi Area Footer {isFooterLandscape ? 'Landscape' : 'Portrait'}:
                                        </span>
                                        <span className="font-bold text-primary">{activeHeightMm} mm</span>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <input
                                          type="range"
                                          min={8}
                                          max={50}
                                          step={1}
                                          value={activeHeightMm}
                                          onChange={(e) => updateField(footerHeightMmKey, Number(e.target.value))}
                                          className="flex-1 accent-primary"
                                        />
                                        <Input
                                          type="number"
                                          className="w-16 h-7 text-xs text-center"
                                          min={8}
                                          max={60}
                                          value={activeHeightMm}
                                          onChange={(e) => updateField(footerHeightMmKey, Math.max(8, Math.min(60, Number(e.target.value) || (isFooterLandscape ? 16 : 20))))}
                                        />
                                        <span className="text-xs text-muted-foreground">mm</span>
                                      </div>
                                      <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                                        💡 <em>Ukuran {isFooterLandscape ? 'Landscape (lebar 297/330 mm)' : 'Portrait (lebar 210/215 mm)'} diterapkan otomatis sesuai orientasi lembar dokumen.</em>
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="py-4 space-y-2">
                                <ImageIcon className="h-8 w-8 text-muted-foreground mx-auto" />
                                <p className="text-xs text-muted-foreground">
                                  Upload berkas gambar banner footer resmi {isFooterLandscape ? 'ukuran Landscape (lebar)' : 'ukuran Portrait (tegak)'} (Maks. 1 MB).
                                </p>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={uploadingField === footerUrlKey}
                                  onClick={() => activeInputRef.current?.click()}
                                >
                                  <Upload className="h-3.5 w-3.5 mr-1" />
                                  Unggah Banner Footer {isFooterLandscape ? 'Landscape' : 'Portrait'}
                                </Button>
                              </div>
                            )}
                            <input
                              ref={footerImageInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleImageUpload(e, 'footer_image_url')}
                            />
                            <input
                              ref={footerLandscapeInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleImageUpload(e, 'footer_image_url_landscape')}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="space-y-3 pt-2 border-t">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-xs font-semibold">Tampilkan Keterangan / Validasi Dokumen Sah</Label>
                          <p className="text-[11px] text-muted-foreground">Teks di sudut kanan bawah footer (misal: "Dokumen Sah Akademik")</p>
                        </div>
                        <Switch
                          checked={form.show_page_number}
                          onCheckedChange={(checked) => updateField('show_page_number', checked)}
                        />
                      </div>
                      {form.show_page_number && (
                        <div className="space-y-1 pl-1">
                          <Label className="text-xs">Teks Keterangan / Watermark Sah</Label>
                          <Input
                            value={form.footer_watermark_text ?? 'Dokumen Sah Akademik'}
                            onChange={(e) => updateField('footer_watermark_text', e.target.value)}
                            placeholder="Contoh: Dokumen Sah Akademik"
                            className="h-8 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
            </TabsContent>

            {/* TAB 4: PEJABAT PENGESAHAN */}
            <TabsContent value="pejabat" className="space-y-4 pt-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Pejabat & Lokasi Pengesahan</CardTitle>
                  <CardDescription className="text-xs">
                    Data default yang dicantumkan pada kolom tanda tangan di bagian akhir lembar dokumen.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Kota Pengesahan Default</Label>
                    <Input
                      value={form.default_city}
                      onChange={(e) => updateField('default_city', e.target.value)}
                      placeholder="Contoh: Ponorogo atau Bantul"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Dicantumkan sebelum tanggal pengesahan di atas tanda tangan, contoh: "{form.default_city || 'Ponorogo'}, 21 Oktober 2026"
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t">
                    <div className="space-y-0.5">
                      <Label className="text-xs font-semibold">Tampilkan Tanggal Pengesahan</Label>
                      <p className="text-[11px] text-muted-foreground">
                        Cantumkan kota dan tanggal di atas kolom tanda tangan
                      </p>
                    </div>
                    <Switch
                      checked={form.show_signature_date !== false}
                      onCheckedChange={(checked) => updateField('show_signature_date', checked)}
                    />
                  </div>

                  {form.show_signature_date !== false && (
                    <div className="space-y-1.5 pl-1 pt-1">
                      <Label className="text-xs">Mekanisme Penetapan Tanggal</Label>
                      <Select
                        value={form.date_source || 'last_signature'}
                        onValueChange={(val) => updateField('date_source', val as 'last_signature' | 'today')}
                      >
                        <SelectTrigger className="text-xs h-9">
                          <SelectValue placeholder="Pilih mekanisme tanggal..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="last_signature" className="text-xs">
                            <div className="flex flex-col text-left">
                              <span className="font-medium">Mengikuti Tanggal Pengesahan Terakhir (Rekomendasi)</span>
                              <span className="text-[10px] text-muted-foreground">
                                Mengambil tanggal persetujuan/tanda tangan terakhir dari pejabat berwenang
                              </span>
                            </div>
                          </SelectItem>
                          <SelectItem value="today" className="text-xs">
                            <div className="flex flex-col text-left">
                              <span className="font-medium">Tanggal Hari Ini (Real-Time Cetak)</span>
                              <span className="text-[10px] text-muted-foreground">
                                Mengambil tanggal saat lembar dokumen dibuka atau dicetak
                              </span>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* PENGESAHAN 1: KETUA PROGRAM STUDI (KAPRODI) */}
                  <div className="space-y-3 pt-3 border-t">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <UserCheck className="h-4 w-4 text-primary" />
                          Ketua Program Studi (Kaprodi)
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Tautkan ke akun dosen terdaftar agar tanda tangan digital terhubung otomatis (Skema B).
                        </p>
                      </div>
                      {form.kaprodi_signature_url ? (
                        <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-300 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" /> TTD Digital Aktif
                        </Badge>
                      ) : form.kaprodi_profile_id ? (
                        <Badge variant="outline" className="text-amber-700 bg-amber-50 border-amber-300 text-[10px] gap-1">
                          <Info className="h-3 w-3" /> Belum Upload TTD di Akun
                        </Badge>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-slate-600">Pilih Akun Dosen Pemangku Jabatan:</Label>
                      <Select
                        value={form.kaprodi_profile_id || 'manual'}
                        onValueChange={handleKaprodiSelect}
                      >
                        <SelectTrigger className="text-xs h-9">
                          <SelectValue placeholder="Pilih akun dosen..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manual" className="text-xs font-medium text-muted-foreground">
                            ✏️ Input Manual (Tanpa Tautan Akun)
                          </SelectItem>
                          {dosenList.map((d) => (
                            <SelectItem key={d.id} value={d.id} className="text-xs">
                              <div className="flex items-center justify-between w-full gap-2">
                                <span>{d.full_name} {d.nip ? `(NIP: ${d.nip})` : ''}</span>
                                {d.signature_url && (
                                  <span className="text-[9px] text-emerald-600 font-semibold ml-2">✓ Ada TTD</span>
                                )}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">Nama Lengkap & Gelar</Label>
                        <Input
                          value={form.kaprodi_name}
                          onChange={(e) => updateField('kaprodi_name', e.target.value)}
                          placeholder="Contoh: Dr. Fulan, M.Pd."
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">NIDN</Label>
                        <Input
                          value={form.kaprodi_nidn}
                          onChange={(e) => updateField('kaprodi_nidn', e.target.value)}
                          placeholder="Contoh: 0712345678"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    {/* Pratinjau Tanda Tangan Digital Kaprodi jika ada */}
                    {form.kaprodi_signature_url && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-24 bg-white border border-slate-300 rounded p-1 flex items-center justify-center">
                            <img src={form.kaprodi_signature_url} alt="TTD Kaprodi" className="max-h-8 max-w-full object-contain" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-800">Tanda Tangan Digital Terhubung</p>
                            <p className="text-[10px] text-slate-500">Tanda tangan dari akun dosen ini otomatis disematkan pada dokumen resmi.</p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 shrink-0"
                          onClick={() => downloadFile(form.kaprodi_signature_url, `TTD_Kaprodi_${(form.kaprodi_name || 'Kaprodi').replace(/\s+/g, '_')}.png`)}
                          title="Unduh Tanda Tangan Kaprodi"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh TTD
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* PENGESAHAN 2: DEKAN FAKULTAS / PIMPINAN */}
                  <div className="space-y-3 pt-3 border-t">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Building className="h-4 w-4 text-primary" />
                          Dekan Fakultas / Pimpinan Institusi
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Tautkan ke akun pejabat terkait untuk tanda tangan digital otomatis.
                        </p>
                      </div>
                      {form.dekan_signature_url ? (
                        <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-300 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" /> TTD Digital Aktif
                        </Badge>
                      ) : form.dekan_profile_id ? (
                        <Badge variant="outline" className="text-amber-700 bg-amber-50 border-amber-300 text-[10px] gap-1">
                          <Info className="h-3 w-3" /> Belum Upload TTD di Akun
                        </Badge>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-slate-600">Pilih Akun Dosen Pemangku Jabatan:</Label>
                      <Select
                        value={form.dekan_profile_id || 'manual'}
                        onValueChange={handleDekanSelect}
                      >
                        <SelectTrigger className="text-xs h-9">
                          <SelectValue placeholder="Pilih akun dekan/pimpinan..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manual" className="text-xs font-medium text-muted-foreground">
                            ✏️ Input Manual (Tanpa Tautan Akun)
                          </SelectItem>
                          {dosenList.map((d) => (
                            <SelectItem key={d.id} value={d.id} className="text-xs">
                              <div className="flex items-center justify-between w-full gap-2">
                                <span>{d.full_name} {d.nip ? `(NIP: ${d.nip})` : ''}</span>
                                {d.signature_url && (
                                  <span className="text-[9px] text-emerald-600 font-semibold ml-2">✓ Ada TTD</span>
                                )}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">Nama Dekan / Pimpinan</Label>
                        <Input
                          value={form.dekan_name}
                          onChange={(e) => updateField('dekan_name', e.target.value)}
                          placeholder="Contoh: Prof. Dr. Ahmad, M.A."
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">NIDN</Label>
                        <Input
                          value={form.dekan_nidn}
                          onChange={(e) => updateField('dekan_nidn', e.target.value)}
                          placeholder="Contoh: 0787654321"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    {/* Pratinjau Tanda Tangan Digital Dekan jika ada */}
                    {form.dekan_signature_url && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-24 bg-white border border-slate-300 rounded p-1 flex items-center justify-center">
                            <img src={form.dekan_signature_url} alt="TTD Dekan" className="max-h-8 max-w-full object-contain" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-800">Tanda Tangan Digital Terhubung</p>
                            <p className="text-[10px] text-slate-500">Tanda tangan dari akun dekan ini otomatis disematkan pada dokumen resmi.</p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 shrink-0"
                          onClick={() => downloadFile(form.dekan_signature_url, `TTD_Dekan_${(form.dekan_name || 'Dekan').replace(/\s+/g, '_')}.png`)}
                          title="Unduh Tanda Tangan Dekan"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh TTD
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* CARD PENGATURAN QR CODE & HALAMAN VERIFIKASI KEABSAHAN */}
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <CardTitle className="text-base flex items-center gap-2">
                        <QrCode className="h-5 w-5 text-primary" />
                        QR Code & Halaman Verifikasi Keabsahan Dokumen
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Atur penyematan stempel QR Code pada dokumen fisik dan tentukan informasi yang tampil saat discan kamera HP.
                      </CardDescription>
                    </div>
                    <Switch
                      checked={form.qr_code_enabled !== false}
                      onCheckedChange={(checked) => updateField('qr_code_enabled', checked)}
                    />
                  </div>
                </CardHeader>

                {form.qr_code_enabled !== false && (
                  <CardContent className="space-y-5 pt-4">
                    {/* 1. Posisi, Ukuran, & Model Kerapatan QR Code pada Lembar Cetak */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-muted/30 rounded-lg border">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Posisi QR Code</Label>
                        <Select
                          value={form.qr_code_position || 'signature_side'}
                          onValueChange={(val: any) => updateField('qr_code_position', val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Pilih posisi..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="signature_side" className="text-xs">
                              Di Samping Blok Tanda Tangan
                            </SelectItem>
                            <SelectItem value="footer" className="text-xs">
                              Tepat di Atas Sudut Kiri Footer
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Ukuran Fisik Barcode</Label>
                        <Select
                          value={form.qr_code_size || 'medium'}
                          onValueChange={(val: any) => updateField('qr_code_size', val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Pilih ukuran..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="large" className="text-xs">Besar (30 mm - Modul Mantap)</SelectItem>
                            <SelectItem value="medium" className="text-xs">Sedang (24 mm - Standar)</SelectItem>
                            <SelectItem value="small" className="text-xs">Kecil (18 mm - Ringkas)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Model Kotak Barcode</Label>
                        <Select
                          value={form.qr_code_density || 'compact'}
                          onValueChange={(val: any) => updateField('qr_code_density', val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Pilih model..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="compact" className="text-xs">Kotak Besar Dinamis (Mengikuti Data Aktif)</SelectItem>
                            <SelectItem value="ultra_clean" className="text-xs">Kotak Super Besar (Ultra Bersih - Hanya ID)</SelectItem>
                            <SelectItem value="detailed" className="text-xs">Tradisional Padat (Banyak Kotak)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-3 flex items-center justify-between pt-1">
                        <Label className="text-xs font-normal text-muted-foreground">
                          Sertakan teks label keterangan di bawah QR Code ("Pindai untuk verifikasi keaslian")
                        </Label>
                        <Switch
                          checked={form.qr_code_show_label !== false}
                          onCheckedChange={(checked) => updateField('qr_code_show_label', checked)}
                        />
                      </div>
                    </div>

                    {/* 2. Kontrol Informasi yang Ditampilkan Saat QR Code Discan */}
                    <div className="space-y-3">
                      <div>
                        <Label className="text-xs font-bold text-slate-900 block">
                          Kontrol Informasi Halaman Verifikasi Publik (Saat QR Code Discan)
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Pilih data apa saja yang diizinkan tampil di layar HP penguji / publik saat memindai dokumen.
                        </p>
                      </div>

                      {/* Petunjuk Efek Pemangkasan Data terhadap Barcode */}
                      <div className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                        <span className="text-base leading-none">💡</span>
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[11px]">Pengaruh Terhadap Ukuran Kotak Barcode:</p>
                          <p className="text-[10px] text-emerald-800 leading-relaxed">
                            Setiap opsi di bawah yang dinonaktifkan (misalnya Judul Skripsi, Pejabat Pengesah, NIM, atau Ringkasan Aktivitas) secara otomatis akan <strong>memangkas muatan data barcode</strong>, sehingga kisi kotak-kotak QR Code pada lembar cetak otomatis menjadi <strong>jauh lebih besar, renggang, tebal, dan sangat mudah dipindai</strong>.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 border rounded-lg p-3 bg-card divide-y divide-border/60">
                        {/* Switch Item 1: Badge Status */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Pita Status Keabsahan</span>
                            <span className="text-[10px] text-muted-foreground">Banner hijau "DOKUMEN RESMI TERVERIFIKASI & SAH"</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_badge !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_badge', c)}
                          />
                        </div>

                        {/* Switch Item 2: Nomor Dokumen */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Nomor Registrasi / Kode Unik</span>
                            <span className="text-[10px] text-muted-foreground">Kode unik dokumen (contoh: #DOC-TA-202610-88492)</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_doc_number !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_doc_number', c)}
                          />
                        </div>

                        {/* Switch Item 3: Nama Mahasiswa */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Nama Mahasiswa</span>
                            <span className="text-[10px] text-muted-foreground">Tampilkan nama lengkap mahasiswa pemilik dokumen</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_student_name !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_student_name', c)}
                          />
                        </div>

                        {/* Switch Item 4: NIM Mahasiswa */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Nomor Induk Mahasiswa (NIM)</span>
                            <span className="text-[10px] text-muted-foreground">Tampilkan NIM mahasiswa</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_student_nim !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_student_nim', c)}
                          />
                        </div>

                        {/* Switch Item 5: Program Studi */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Program Studi & Angkatan</span>
                            <span className="text-[10px] text-muted-foreground">Tampilkan prodi dan tahun akademik</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_student_prodi !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_student_prodi', c)}
                          />
                        </div>

                        {/* Switch Item 6: Judul Tugas Akhir */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Judul Tugas Akhir / Topik Dokumen</span>
                            <span className="text-[10px] text-muted-foreground">Menampilkan judul skripsi untuk mencegah kecurangan isi</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_topic_title !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_topic_title', c)}
                          />
                        </div>

                        {/* Switch Item 7: Pejabat Pengesah */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Daftar Pejabat Pengesah (Audit Trail)</span>
                            <span className="text-[10px] text-muted-foreground">Nama & NIDN Dosen Pembimbing serta Ketua Program Studi</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_signers !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_signers', c)}
                          />
                        </div>

                        {/* Switch Item 8: Waktu Pengesahan Presisi */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Waktu Persis Pengesahan (Tanggal & Jam WIB)</span>
                            <span className="text-[10px] text-muted-foreground">Sebagai bukti digital kapan pejabat menekan tombol sah</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_timestamps !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_timestamps', c)}
                          />
                        </div>

                        {/* Switch Item 9: Ringkasan Aktivitas */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Ringkasan Aktivitas Bimbingan / SKS</span>
                            <span className="text-[10px] text-muted-foreground">Jumlah sesi konsultasi yang telah disetujui dosen</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_activity_summary !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_activity_summary', c)}
                          />
                        </div>

                        {/* Switch Item 10: Klausul Hukum UU ITE */}
                        <div className="flex items-center justify-between py-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-800 block">Klausul Landasan Hukum (UU ITE)</span>
                            <span className="text-[10px] text-muted-foreground">Keterangan bahwa dokumen elektronik sah diakui negara</span>
                          </div>
                          <Switch
                            checked={form.qr_verify_show_legal_note !== false}
                            onCheckedChange={(c) => updateField('qr_verify_show_legal_note', c)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Kustomisasi Teks & Kop Halaman Verifikasi HP */}
                    <div className="space-y-3 p-3 bg-muted/20 border rounded-lg">
                      <div className="space-y-0.5">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <Building className="h-3.5 w-3.5 text-primary" />
                          Kustomisasi Teks Kop & Label Halaman Verifikasi HP
                        </Label>
                        <p className="text-[10px] text-muted-foreground">
                          Atur nama kampus, lembaga, dan teks yang tampil pada portal verifikasi saat barcode discan kamera HP.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Baris 1 Kop (Kementerian / Yayasan)</Label>
                          <Input
                            value={form.qr_verify_header_line_1 ?? (form.institution_line_1 || '')}
                            onChange={(e) => updateField('qr_verify_header_line_1', e.target.value)}
                            placeholder="Contoh: SEKOLAH TINGGI ILMU TARBIYAH MADANI"
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Baris 2 Kop (Nama Kampus / Perguruan Tinggi)</Label>
                          <Input
                            value={form.qr_verify_header_line_2 ?? (form.institution_line_2 || '')}
                            onChange={(e) => updateField('qr_verify_header_line_2', e.target.value)}
                            placeholder="Contoh: STIT MADANI YOGYAKARTA"
                            className="h-8 text-xs font-bold"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Subtitle Layanan Verifikasi</Label>
                          <Input
                            value={form.qr_verify_header_subtitle ?? 'Layanan Verifikasi Dokumen & Keabsahan Akademik'}
                            onChange={(e) => updateField('qr_verify_header_subtitle', e.target.value)}
                            placeholder="Layanan Verifikasi Dokumen & Keabsahan Akademik"
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Label Status Aktivitas</Label>
                          <Input
                            value={form.qr_verify_activity_badge_text ?? 'Terdaftar di SIAKAD'}
                            onChange={(e) => updateField('qr_verify_activity_badge_text', e.target.value)}
                            placeholder="Contoh: Terdaftar di SIAKAD"
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Judul Status Sah</Label>
                          <Input
                            value={form.qr_verify_badge_verified_title ?? 'DOKUMEN RESMI TERVERIFIKASI & SAH'}
                            onChange={(e) => updateField('qr_verify_badge_verified_title', e.target.value)}
                            placeholder="Contoh: DOKUMEN RESMI TERVERIFIKASI & SAH"
                            className="h-8 text-xs font-bold"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Label Lencana Status</Label>
                          <Input
                            value={form.qr_verify_badge_verified_label ?? 'Autentik ✓'}
                            onChange={(e) => updateField('qr_verify_badge_verified_label', e.target.value)}
                            placeholder="Contoh: Autentik ✓"
                            className="h-8 text-xs font-semibold"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px] font-medium text-slate-700">Teks Penjelasan Keabsahan Dokumen (Kotak Hijau)</Label>
                          <Textarea
                            value={form.qr_verify_badge_verified_desc ?? 'Dokumen ini secara resmi tercatat dalam pangkalan data akademik dan telah dibubuhi stempel tanda tangan digital yang sah oleh pejabat berwenang.'}
                            onChange={(e) => updateField('qr_verify_badge_verified_desc', e.target.value)}
                            placeholder="Tuliskan keterangan resmi keabsahan dokumen..."
                            rows={2}
                            className="text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 4. Teks Pesan Bantuan / Kontak Kampus */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Pesan Footer / Kontak Konfirmasi Kampus</Label>
                      <Textarea
                        value={form.qr_verify_custom_footer_message ?? ''}
                        onChange={(e) => updateField('qr_verify_custom_footer_message', e.target.value)}
                        placeholder="Contoh: Jika memerlukan konfirmasi lebih lanjut, hubungi BAAK STITMA: baak@stitmadani.ac.id"
                        rows={2}
                        className="text-xs"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Pesan ini akan ditampilkan di bagian paling bawah halaman verifikasi HP.
                      </p>
                    </div>

                    {/* 5. Link Cek Pratinjau Langsung */}
                    <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4 text-primary" />
                        <span className="text-xs font-medium text-slate-800">
                          Lihat Simulasi Halaman Verifikasi HP
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs h-7 gap-1"
                        onClick={() => window.open('/verifikasi-dokumen?id=sample', '_blank')}
                      >
                        <ExternalLink className="h-3 w-3" />
                        Uji Buka Layar HP
                      </Button>
                    </div>
                  </CardContent>
                )}
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* PANEL KANAN: LIVE INTERACTIVE PREVIEW DOKUMEN (5 Kolom) */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
          <Card className="border-primary/20 shadow-sm">
            <CardHeader className="pb-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <Eye className="h-4 w-4 text-primary" />
                    Pratinjau Lembar Kertas
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    Skala simulasi: {form.paper_size} ({previewOrientation})
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs">
                  {form.paper_size}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="inline-flex rounded-md border p-0.5 bg-slate-100 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOrientation('portrait');
                      setKopOrientationTab('portrait');
                      setFooterOrientationTab('portrait');
                    }}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      previewOrientation === 'portrait'
                        ? 'bg-white shadow-xs text-primary font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Portrait
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOrientation('landscape');
                      setKopOrientationTab('landscape');
                      setFooterOrientationTab('landscape');
                    }}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      previewOrientation === 'landscape'
                        ? 'bg-white shadow-xs text-primary font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Landscape
                  </button>
                </div>
                <div className="inline-flex rounded-md border p-0.5 bg-slate-100 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setPreviewKopMode('with_kop')}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      previewKopMode === 'with_kop'
                        ? 'bg-white shadow-xs text-primary font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Dgn Kop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewKopMode('without_kop')}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      previewKopMode === 'without_kop'
                        ? 'bg-white shadow-xs text-amber-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tanpa Kop
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-3 bg-muted/40 flex justify-center">
              {/* LEMBAR KERTAS FISIK SIMULASI */}
              <div
                className={`w-full ${isPreviewPortrait ? 'max-w-[360px]' : 'max-w-[420px]'} bg-white text-slate-900 shadow-md rounded-sm border transition-all flex flex-col justify-between overflow-hidden ${ratioStyle}`}
                style={{
                  paddingTop: `${Math.max((previewKopMode === 'without_kop' ? (form.margin_top_without_kop ?? 20) : form.margin_top) / 3, 6)}px`,
                  paddingBottom: `${Math.max((previewKopMode === 'without_kop' ? (form.margin_bottom_without_kop ?? form.margin_bottom) : form.margin_bottom) / 3, 6)}px`,
                  paddingLeft: `${Math.max((previewKopMode === 'without_kop' ? (form.margin_left_without_kop ?? form.margin_left) : form.margin_left) / 3, 8)}px`,
                  paddingRight: `${Math.max((previewKopMode === 'without_kop' ? (form.margin_right_without_kop ?? form.margin_right) : form.margin_right) / 3, 8)}px`,
                }}
              >
                {/* 1. KOP SURAT */}
                {previewKopMode !== 'without_kop' && form.header_mode === 'image' && previewHeaderBanner.imageUrl && (
                  <div
                    className="w-full mb-1.5 overflow-hidden shrink-0"
                    style={
                      previewHeaderBanner.fullBleed
                        ? {
                            marginTop: `-${Math.max(form.margin_top / 3, 6)}px`,
                            marginLeft: `-${Math.max(form.margin_left / 3, 8)}px`,
                            marginRight: `-${Math.max(form.margin_right / 3, 8)}px`,
                            width: `calc(100% + ${Math.max(form.margin_left / 3, 8) + Math.max(form.margin_right / 3, 8)}px)`,
                          }
                        : undefined
                    }
                  >
                    <img
                      src={previewHeaderBanner.imageUrl}
                      alt="Kop"
                      className={`w-full block ${
                        previewHeaderBanner.heightMode === 'auto'
                          ? 'h-auto'
                          : 'object-cover object-top'
                      }`}
                      style={
                        previewHeaderBanner.heightMode === 'auto'
                          ? undefined
                          : { height: `${Math.round(previewHeaderBanner.heightMm * previewMmScale)}px` }
                      }
                    />
                  </div>
                )}

                {previewKopMode !== 'without_kop' && form.header_mode === 'text' && (
                  <div className="w-full border-b-[2px] border-b-slate-900 pb-1 mb-1.5 shrink-0">
                    <div className="flex items-center justify-between gap-1">
                      {form.header_logo_left_url ? (
                        <img src={form.header_logo_left_url} alt="Logo L" className="h-7 w-7 object-contain shrink-0" />
                      ) : (
                        <div className="h-6 w-6 rounded-full bg-slate-200 shrink-0" />
                      )}

                      <div className="text-center flex-1 leading-tight px-1">
                        <p className="text-[7px] text-slate-700 tracking-wider font-medium">{form.institution_line_1}</p>
                        <p className="text-[8px] font-bold text-slate-900">{form.institution_line_2}</p>
                        <p className="text-[7.5px] font-semibold text-slate-800">{form.faculty_name} - {form.program_name}</p>
                        <p className="text-[6px] text-slate-500 truncate">{form.address_line}</p>
                      </div>

                      {form.header_logo_right_url ? (
                        <img src={form.header_logo_right_url} alt="Logo R" className="h-7 w-7 object-contain shrink-0" />
                      ) : (
                        <div className="w-6 shrink-0" />
                      )}
                    </div>
                    {/* Garis ganda kop dinas */}
                    <div className="border-t border-slate-900 mt-1" />
                  </div>
                )}

                {/* 2. AREA KONTEN CONTOH */}
                <div className={`flex-1 min-h-0 flex flex-col justify-between ${isPreviewPortrait ? 'py-1 text-[7px] space-y-2' : 'py-0.5 text-[6px] space-y-1'}`}>
                  <div>
                    <div className="text-center font-bold text-[8px] uppercase tracking-wide border-b pb-0.5 mb-1">
                      KARTU KENDALI BIMBINGAN TUGAS AKHIR
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[6px] text-slate-700 bg-slate-50 p-1 rounded border border-slate-200 mb-1">
                      <div>Nama : <strong>Ahmad Fauzi</strong></div>
                      <div>NIM : <strong>422026</strong></div>
                      <div>Prodi : <strong>{form.program_name || 'Informatika'}</strong></div>
                      <div>Dosen : <strong>Dr. Fulan, M.Kom</strong></div>
                    </div>

                    {/* Tabel Mini Dummy */}
                    <table className="w-full border-collapse border border-slate-300 text-[5.5px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 px-1 py-0.5 text-center w-4">No</th>
                          <th className="border border-slate-300 px-1 py-0.5 text-left">Materi Bimbingan</th>
                          <th className="border border-slate-300 px-1 py-0.5 text-center w-12">Paraf</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 text-center py-0.5">1</td>
                          <td className="border border-slate-300 px-1">Bab I: Pendahuluan & Rumusan</td>
                          <td className="border border-slate-300 text-center text-emerald-600 font-semibold">[Paraf]</td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 text-center py-0.5">2</td>
                          <td className="border border-slate-300 px-1">Bab II: Tinjauan Pustaka</td>
                          <td className="border border-slate-300 text-center text-emerald-600 font-semibold">[Paraf]</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Blok Tanda Tangan Simulasi */}
                  <div className="pt-1 text-[6px]">
                    {form.show_signature_date !== false && (
                      <p className="text-right text-[5.5px] text-slate-600 mb-0.5">
                        {form.default_city || 'Ponorogo'}, 20 Oktober 2026
                      </p>
                    )}
                    <div className="flex items-center justify-around text-center pt-0.5 gap-2">
                      {form.qr_code_enabled !== false && form.qr_code_position !== 'footer' && (
                        <div className="w-7 h-7 bg-white border border-slate-300 rounded p-0.5 flex flex-col items-center justify-center shrink-0 shadow-xs">
                          <div className="w-4 h-4 bg-slate-900 rounded-[1px] flex items-center justify-center text-[4px] text-white font-mono">
                            QR
                          </div>
                          <span className="text-[3px] text-slate-500 mt-0.5 leading-none">Verifikasi</span>
                        </div>
                      )}
                      <div>
                        <p className="text-[5.5px] text-slate-500">Mahasiswa,</p>
                        <div className={`${isPreviewPortrait ? 'h-5' : 'h-3'} flex items-center justify-center font-serif text-[6.5px] italic text-slate-400`}>
                          (Ttd)
                        </div>
                        <p className="font-semibold text-slate-800">Ahmad Fauzi</p>
                        <p className="text-[5px] text-slate-500">NIM. 422026</p>
                      </div>
                      <div>
                        <p className="text-[5.5px] text-slate-500">Dosen Pembimbing,</p>
                        <div className={`${isPreviewPortrait ? 'h-5' : 'h-3'} flex items-center justify-center font-serif text-[6.5px] italic text-slate-400`}>
                          (Ttd)
                        </div>
                        <p className="font-semibold text-slate-800">{form.kaprodi_name || 'Dr. Fulan, M.Kom'}</p>
                        <p className="text-[5px] text-slate-500">NIDN. {form.kaprodi_nidn || '0712345678'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* QR Code Simulasi Tepat 1 cm di atas Sudut Kiri Footer */}
                {form.qr_code_enabled !== false && form.qr_code_position === 'footer' && (
                  <div className="w-full flex justify-start items-end mb-2 shrink-0">
                    <div className="w-5 h-5 bg-white border border-slate-400 rounded-[1px] p-0.5 flex flex-col items-center justify-center shadow-xs">
                      <div className="w-3.5 h-3.5 bg-slate-900 rounded-[1px] flex items-center justify-center text-[3.5px] text-white font-mono">
                        QR
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. FOOTER */}
                {form.footer_enabled && (
                  <div
                    className={`overflow-hidden shrink-0 ${
                      form.footer_mode === 'image' && previewFooterBanner.fullBleed
                        ? ''
                        : 'border-t border-slate-200 pt-1'
                    }`}
                    style={
                      form.footer_mode === 'image' && previewFooterBanner.fullBleed
                        ? {
                            marginBottom: `-${Math.max((previewKopMode === 'without_kop' ? (form.margin_bottom_without_kop ?? form.margin_bottom) : form.margin_bottom) / 3, 6)}px`,
                            marginLeft: `-${Math.max((previewKopMode === 'without_kop' ? (form.margin_left_without_kop ?? form.margin_left) : form.margin_left) / 3, 8)}px`,
                            marginRight: `-${Math.max((previewKopMode === 'without_kop' ? (form.margin_right_without_kop ?? form.margin_right) : form.margin_right) / 3, 8)}px`,
                            width: `calc(100% + ${Math.max((previewKopMode === 'without_kop' ? (form.margin_left_without_kop ?? form.margin_left) : form.margin_left) / 3, 8) + Math.max((previewKopMode === 'without_kop' ? (form.margin_right_without_kop ?? form.margin_right) : form.margin_right) / 3, 8)}px)`,
                          }
                        : undefined
                    }
                  >
                    {form.footer_mode === 'text' ? (
                      <div className="flex justify-between items-center text-[5.5px] text-slate-500">
                        <p className="truncate max-w-[200px]">{form.footer_text}</p>
                        {form.show_page_number && <span>{form.footer_watermark_text || 'Dokumen Sah Akademik'}</span>}
                      </div>
                    ) : previewFooterBanner.imageUrl ? (
                      <div className="relative w-full">
                        <img
                          src={previewFooterBanner.imageUrl}
                          alt="Footer"
                          className={`w-full block ${
                            previewFooterBanner.heightMode === 'auto'
                              ? 'h-auto'
                              : 'object-cover object-bottom'
                          }`}
                          style={
                            previewFooterBanner.heightMode === 'auto'
                              ? undefined
                              : { height: `${Math.round(previewFooterBanner.heightMm * previewMmScale)}px` }
                          }
                        />
                        {form.show_page_number && (
                          <span className="absolute bottom-0.5 right-1 text-[5px] bg-white/80 px-1 rounded text-slate-600">
                            {form.footer_watermark_text || 'Dokumen Sah Akademik'}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="pt-3 border-t flex justify-between">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Info className="h-3.5 w-3.5" /> Margin: T:{previewKopMode === 'without_kop' ? (form.margin_top_without_kop ?? 20) : form.margin_top} B:{previewKopMode === 'without_kop' ? (form.margin_bottom_without_kop ?? form.margin_bottom) : form.margin_bottom} L:{previewKopMode === 'without_kop' ? (form.margin_left_without_kop ?? form.margin_left) : form.margin_left} R:{previewKopMode === 'without_kop' ? (form.margin_right_without_kop ?? form.margin_right) : form.margin_right} mm {previewKopMode === 'without_kop' ? '(Tanpa Kop)' : '(Standar)'}
              </span>
              <Button variant="outline" size="sm" className="text-xs" onClick={handleTestPrint}>
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                Cetak Lembar
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </TabsContent>

    <TabsContent value="templates" className="mt-4">
      <ErrorBoundary>
        <DocumentTemplateCustomizer />
      </ErrorBoundary>
    </TabsContent>
  </Tabs>

  {/* ELEMEN OFFSCREEN UNTUK UJI CETAK KOP DOKUMEN */}
  <div className="fixed -left-[9999px] top-0 pointer-events-none opacity-0 overflow-hidden" aria-hidden="true">
    <UniversalDocumentContainer
      containerId="admin-kop-printable-sheet"
      templateCode={previewKopMode === 'without_kop' ? 'surat_pengesahan_proposal' : 'kartu_bimbingan_ta'}
      docSettingsOverride={form}
      templateOverride={{
        show_kop: previewKopMode !== 'without_kop',
        orientation: previewOrientation,
        custom_margins: previewKopMode === 'without_kop' ? {
          top: form.margin_top_without_kop ?? 20,
          bottom: form.margin_bottom_without_kop ?? form.margin_bottom,
          left: form.margin_left_without_kop ?? form.margin_left,
          right: form.margin_right_without_kop ?? form.margin_right,
        } : undefined,
      }}
      variables={{}}
    />
  </div>
</div>
  );
}
