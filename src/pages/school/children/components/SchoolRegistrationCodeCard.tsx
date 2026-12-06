import { useEffect, useState } from 'react';
import {
    Check,
    Copy,
    KeyRound,
    Loader2,
    PauseCircle,
    PlayCircle,
    RefreshCw,
    ShieldAlert,
} from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Modal } from '../../../../components/ui/modal';
import {
    formatSchoolCodeNotice,
    normalizeSchoolCode,
    validateSchoolCode,
} from '../../../../lib/family-codes';
import {
    FamilyAccessService,
    type SchoolRegistrationCode,
} from '../../../../services/family-access.service';

interface SchoolRegistrationCodeCardProps {
    schoolId: string;
    schoolName?: string;
}

const formatDateTime = (value: string) =>
    new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));

export function SchoolRegistrationCodeCard({
    schoolId,
    schoolName,
}: SchoolRegistrationCodeCardProps) {
    const [record, setRecord] = useState<SchoolRegistrationCode | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [copiedType, setCopiedType] = useState<'code' | 'notice' | null>(null);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [draftCode, setDraftCode] = useState('');
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                setIsLoading(true);
                setLoadError(null);
                const data = await FamilyAccessService.getSchoolCode(schoolId);
                if (active) setRecord(data);
            } catch (err) {
                console.error('Error loading school registration code:', err);
                if (active) setLoadError('No se pudo cargar el código de registro del colegio.');
            } finally {
                if (active) setIsLoading(false);
            }
        };
        void load();
        return () => {
            active = false;
        };
    }, [schoolId]);

    const copyText = async (text: string, type: 'code' | 'notice') => {
        try {
            await navigator.clipboard?.writeText(text);
            setCopiedType(type);
            window.setTimeout(() => {
                setCopiedType(current => (current === type ? null : current));
            }, 2000);
        } catch {
            setActionError('No se pudo copiar al portapapeles.');
        }
    };

    const openEditModal = () => {
        setDraftCode(record?.code ?? '');
        setFormError(null);
        setActionError(null);
        setIsModalOpen(true);
    };

    const handleSaveCustomCode = async (event: React.FormEvent) => {
        event.preventDefault();
        const validation = validateSchoolCode(draftCode);
        if (validation) {
            setFormError(validation);
            return;
        }

        try {
            setIsSaving(true);
            setFormError(null);
            const updated = await FamilyAccessService.upsertSchoolCode(
                schoolId,
                normalizeSchoolCode(draftCode),
                record?.active ?? true,
            );
            setRecord(updated);
            setIsModalOpen(false);
        } catch (err) {
            setFormError(
                err instanceof Error ? err.message : 'No se pudo guardar el código del colegio.',
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleAutoRotate = async () => {
        try {
            setIsSaving(true);
            setFormError(null);
            setActionError(null);
            const updated = await FamilyAccessService.upsertSchoolCode(
                schoolId,
                null,
                record?.active ?? true,
            );
            setRecord(updated);
            setIsModalOpen(false);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'No se pudo rotar el código.';
            if (isModalOpen) setFormError(msg);
            else setActionError(msg);
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleActive = async () => {
        if (!record) return;
        try {
            setIsSaving(true);
            setActionError(null);
            const updated = await FamilyAccessService.setSchoolCodeActive(schoolId, !record.active);
            setRecord(updated);
        } catch (err) {
            setActionError(
                err instanceof Error ? err.message : 'No se pudo cambiar el estado del código.',
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <>
            <Card className="border-gray-200 bg-white">
                <CardContent className="p-4 sm:p-5">
                    {isLoading ? (
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                            <Loader2 className="h-4 w-4 animate-spin text-primary-600" />
                            Cargando código de registro del colegio...
                        </div>
                    ) : loadError ? (
                        <div className="text-sm text-red-700" role="alert">
                            {loadError}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <KeyRound className="h-4 w-4 text-primary-600" />
                                    <h2 className="text-sm font-semibold text-gray-900">
                                        Código genérico del colegio para familias
                                    </h2>
                                    {record ? (
                                        <Badge variant={record.active ? 'success' : 'warning'}>
                                            {record.active ? 'Activo' : 'Pausado'}
                                        </Badge>
                                    ) : (
                                        <Badge variant="default">Sin configurar</Badge>
                                    )}
                                </div>

                                {record ? (
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="rounded-md border border-primary-200 bg-primary-50 px-3 py-1 font-mono text-base font-bold tracking-wider text-primary-700">
                                            {record.code}
                                        </span>
                                        <span className="text-xs text-gray-500">
                                            Última rotación: {formatDateTime(record.rotated_at)}
                                        </span>
                                    </div>
                                ) : (
                                    <p className="text-sm text-gray-600">
                                        Configura un código legible único (ej. <code className="font-mono">CEIP-SOL-26</code>) para que las familias identifiquen el centro al registrarse.
                                    </p>
                                )}

                                <p className="flex items-start gap-1.5 text-xs text-amber-800">
                                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                                    <span>
                                        Canal general: difunde este código por circular o correo informativo. Nunca lo envíes en el mismo mensaje que un código personal de alumno.
                                    </span>
                                </p>

                                {actionError && (
                                    <p className="text-xs text-red-600" role="alert">
                                        {actionError}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {record ? (
                                    <>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => void copyText(record.code, 'code')}
                                            disabled={isSaving}
                                        >
                                            {copiedType === 'code' ? (
                                                <Check className="mr-1.5 h-4 w-4 text-green-600" />
                                            ) : (
                                                <Copy className="mr-1.5 h-4 w-4" />
                                            )}
                                            {copiedType === 'code' ? 'Copiado' : 'Copiar código'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                void copyText(
                                                    formatSchoolCodeNotice({
                                                        schoolName: schoolName ?? '',
                                                        schoolCode: record.code,
                                                    }),
                                                    'notice',
                                                )
                                            }
                                            disabled={isSaving}
                                        >
                                            {copiedType === 'notice' ? (
                                                <Check className="mr-1.5 h-4 w-4 text-green-600" />
                                            ) : (
                                                <Copy className="mr-1.5 h-4 w-4" />
                                            )}
                                            {copiedType === 'notice' ? 'Circular copiada' : 'Copiar aviso circular'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={openEditModal}
                                            disabled={isSaving}
                                        >
                                            <RefreshCw className="mr-1.5 h-4 w-4" />
                                            Editar / Rotar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => void handleToggleActive()}
                                            disabled={isSaving}
                                        >
                                            {record.active ? (
                                                <>
                                                    <PauseCircle className="mr-1.5 h-4 w-4 text-amber-600" />
                                                    Pausar
                                                </>
                                            ) : (
                                                <>
                                                    <PlayCircle className="mr-1.5 h-4 w-4 text-green-600" />
                                                    Activar
                                                </>
                                            )}
                                        </Button>
                                    </>
                                ) : (
                                    <>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => void handleAutoRotate()}
                                            disabled={isSaving}
                                        >
                                            {isSaving ? (
                                                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                            ) : (
                                                <RefreshCw className="mr-1.5 h-4 w-4" />
                                            )}
                                            Generar automático
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={openEditModal}
                                            disabled={isSaving}
                                        >
                                            Configurar código
                                        </Button>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => !isSaving && setIsModalOpen(false)}
                title={record ? 'Editar o rotar código del colegio' : 'Configurar código del colegio'}
                size="md"
            >
                <form onSubmit={handleSaveCustomCode} className="space-y-5">
                    <div className="space-y-2">
                        <Label htmlFor="school-registration-code">Código legible del centro</Label>
                        <Input
                            id="school-registration-code"
                            value={draftCode}
                            onChange={event => {
                                setDraftCode(event.target.value.toUpperCase());
                                setFormError(null);
                            }}
                            placeholder="Ej. CEIP-SOL-26"
                            className="font-mono uppercase tracking-wider"
                            maxLength={32}
                            disabled={isSaving}
                            autoFocus
                        />
                        <p className="text-xs text-gray-500">
                            Entre 4 y 32 caracteres: letras A-Z, números 0-9 y guiones simples.
                        </p>
                    </div>

                    {record && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                            Al cambiar o rotar el código, el código anterior dejará de servir para nuevas altas o vinculaciones. Las cuentas ya vinculadas conservan su acceso.
                        </div>
                    )}

                    {formError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                            {formError}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => void handleAutoRotate()}
                            disabled={isSaving}
                        >
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Rotar automáticamente
                        </Button>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setIsModalOpen(false)}
                                disabled={isSaving}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isSaving || !draftCode.trim()}>
                                {isSaving ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Guardando...
                                    </>
                                ) : (
                                    'Guardar código'
                                )}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>
        </>
    );
}
