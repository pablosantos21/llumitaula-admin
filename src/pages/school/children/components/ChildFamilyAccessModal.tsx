import { useCallback, useEffect, useState } from 'react';
import {
    Ban,
    Check,
    Copy,
    KeyRound,
    Loader2,
    MailCheck,
    Printer,
    RefreshCw,
    ShieldAlert,
    UserMinus,
    X,
} from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Modal } from '../../../../components/ui/modal';
import {
    DEFAULT_INVITATION_TTL_DAYS,
    MAX_INVITATION_TTL_DAYS,
    MIN_INVITATION_TTL_DAYS,
    formatPersonalSmsMessage,
    getInvitationStatusMeta,
    suggestNextSlotLabel,
    validateInvitationTtlDays,
    validateSlotLabel,
} from '../../../../lib/family-codes';
import type { Child } from '../../../../services/children.service';
import {
    FamilyAccessService,
    type ChildFamilyAccess,
    type IssuedParentInvitation,
    type LinkedParent,
    type ParentInvitation,
} from '../../../../services/family-access.service';

interface ChildFamilyAccessModalProps {
    isOpen: boolean;
    onClose: () => void;
    child: Child | null;
    onChanged: () => void;
}

const SLOT_PRESETS = ['Tutor 1', 'Tutor 2'] as const;
const TTL_OPTIONS = [7, 14, 21, 30] as const;

const formatDateTime = (value: string | null) =>
    value
        ? new Intl.DateTimeFormat('es-ES', {
              dateStyle: 'short',
              timeStyle: 'short',
          }).format(new Date(value))
        : '—';

const formatDateOnly = (value: string) =>
    new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(new Date(value));

export function ChildFamilyAccessModal({
    isOpen,
    onClose,
    child,
    onChanged,
}: ChildFamilyAccessModalProps) {
    const [access, setAccess] = useState<ChildFamilyAccess | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [slotLabel, setSlotLabel] = useState('Tutor 1');
    const [ttlDays, setTtlDays] = useState<number>(DEFAULT_INVITATION_TTL_DAYS);
    const [isMutating, setIsMutating] = useState(false);

    const [newlyIssued, setNewlyIssued] = useState<IssuedParentInvitation | null>(null);
    const [copiedKind, setCopiedKind] = useState<'code' | 'sms' | null>(null);
    const [showPrintSlip, setShowPrintSlip] = useState(false);
    const [linkToRevoke, setLinkToRevoke] = useState<LinkedParent | null>(null);

    const loadAccess = useCallback(async (childId: string) => {
        try {
            setIsLoading(true);
            setError(null);
            const data = await FamilyAccessService.getChildFamilyAccess(childId);
            setAccess(data);
            setSlotLabel(suggestNextSlotLabel(data.invitations));
        } catch (err) {
            console.error('Error loading child family access:', err);
            setError('No se pudo cargar el acceso de familias para este alumno.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen || !child) {
            setAccess(null);
            setNewlyIssued(null);
            setShowPrintSlip(false);
            setLinkToRevoke(null);
            setError(null);
            return;
        }
        setNewlyIssued(null);
        setShowPrintSlip(false);
        setLinkToRevoke(null);
        setTtlDays(DEFAULT_INVITATION_TTL_DAYS);
        void loadAccess(child.id);
    }, [isOpen, child, loadAccess]);

    if (!isOpen || !child) return null;

    const pendingMatchingSlot = access?.invitations.find(
        inv =>
            inv.status === 'pending' &&
            inv.slot_label.trim().toLowerCase() === slotLabel.trim().toLowerCase(),
    );

    const handleIssueCode = async (targetSlot: string, targetTtl: number) => {
        const slotErr = validateSlotLabel(targetSlot);
        if (slotErr) {
            setError(slotErr);
            return;
        }
        const ttlErr = validateInvitationTtlDays(targetTtl);
        if (ttlErr) {
            setError(ttlErr);
            return;
        }

        try {
            setIsMutating(true);
            setError(null);
            const issued = await FamilyAccessService.issueParentInvitation(
                child.id,
                targetSlot,
                targetTtl,
            );
            setNewlyIssued(issued);
            setShowPrintSlip(false);
            const refreshed = await FamilyAccessService.getChildFamilyAccess(child.id);
            setAccess(refreshed);
            setSlotLabel(suggestNextSlotLabel(refreshed.invitations));
            onChanged();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo emitir el código personal.');
        } finally {
            setIsMutating(false);
        }
    };

    const handleRevokeInvitation = async (invitation: ParentInvitation) => {
        try {
            setIsMutating(true);
            setError(null);
            await FamilyAccessService.revokeParentInvitation(invitation.id);
            if (newlyIssued?.id === invitation.id) {
                setNewlyIssued(null);
                setShowPrintSlip(false);
            }
            const refreshed = await FamilyAccessService.getChildFamilyAccess(child.id);
            setAccess(refreshed);
            onChanged();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo revocar la invitación.');
        } finally {
            setIsMutating(false);
        }
    };

    const handleConfirmRevokeLink = async () => {
        if (!linkToRevoke) return;
        try {
            setIsMutating(true);
            setError(null);
            await FamilyAccessService.revokeParentChildLink(child.id, linkToRevoke.parent_id);
            setLinkToRevoke(null);
            const refreshed = await FamilyAccessService.getChildFamilyAccess(child.id);
            setAccess(refreshed);
            onChanged();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'No se pudo revocar el acceso de la cuenta vinculada.',
            );
        } finally {
            setIsMutating(false);
        }
    };

    const copyText = async (value: string, kind: 'code' | 'sms') => {
        try {
            await navigator.clipboard?.writeText(value);
            setCopiedKind(kind);
            window.setTimeout(() => {
                setCopiedKind(current => (current === kind ? null : current));
            }, 2000);
        } catch {
            setError('No se pudo copiar al portapapeles.');
        }
    };

    const handlePrintSlip = () => {
        setShowPrintSlip(true);
        window.setTimeout(() => window.print(), 50);
    };

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={() => !isMutating && onClose()}
                title={`Acceso familias · ${child.first_name} ${child.last_name}`}
                size="2xl"
            >
                <div className="space-y-6">
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                            <p className="font-semibold">Separación obligatoria de canales</p>
                            <p className="mt-0.5">
                                Entrega cada código personal en mano (carta/papel) o por SMS individual. Nunca envíes el código del colegio y el código personal por el mismo canal o mensaje.
                            </p>
                        </div>
                    </div>

                    {error && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                            {error}
                        </div>
                    )}

                    {/* Newly issued one-time plaintext code box */}
                    {newlyIssued && (
                        <section
                            aria-label="Código personal recién generado"
                            className="space-y-4 rounded-xl border-2 border-primary-300 bg-primary-50/60 p-4"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
                                        Código personal generado ({newlyIssued.slot_label})
                                    </p>
                                    <p className="text-xs text-gray-600">
                                        Válido hasta el {formatDateOnly(newlyIssued.expires_at)}. Solo se muestra esta vez.
                                    </p>
                                </div>
                                {newlyIssued.invalidated_count > 0 && (
                                    <Badge variant="warning">
                                        Código pendiente anterior invalidado
                                    </Badge>
                                )}
                            </div>

                            <div className="rounded-lg border border-primary-200 bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.25em] text-gray-900">
                                {newlyIssued.code}
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void copyText(newlyIssued.code, 'code')}
                                >
                                    {copiedKind === 'code' ? (
                                        <Check className="mr-1.5 h-4 w-4 text-green-600" />
                                    ) : (
                                        <Copy className="mr-1.5 h-4 w-4" />
                                    )}
                                    {copiedKind === 'code' ? 'Código copiado' : 'Copiar código'}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        void copyText(
                                            formatPersonalSmsMessage({
                                                childFirstName: child.first_name,
                                                slotLabel: newlyIssued.slot_label,
                                                personalCode: newlyIssued.code,
                                                expiresAt: newlyIssued.expires_at,
                                            }),
                                            'sms',
                                        )
                                    }
                                >
                                    {copiedKind === 'sms' ? (
                                        <Check className="mr-1.5 h-4 w-4 text-green-600" />
                                    ) : (
                                        <Copy className="mr-1.5 h-4 w-4" />
                                    )}
                                    {copiedKind === 'sms' ? 'SMS copiado' : 'Copiar texto SMS individual'}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={handlePrintSlip}
                                >
                                    <Printer className="mr-1.5 h-4 w-4" />
                                    Imprimir carta en mano
                                </Button>
                            </div>
                        </section>
                    )}

                    {/* Issue personal invitation form */}
                    <form
                        onSubmit={event => {
                            event.preventDefault();
                            void handleIssueCode(slotLabel, ttlDays);
                        }}
                        className="space-y-4 rounded-lg border border-gray-200 bg-gray-50/70 p-4"
                    >
                        <div className="flex items-center gap-2">
                            <KeyRound className="h-4 w-4 text-primary-600" />
                            <h4 className="text-sm font-semibold text-gray-900">
                                Generar código personal de un solo uso
                            </h4>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="invitation-slot-label">Plaza / Progenitor</Label>
                                <Input
                                    id="invitation-slot-label"
                                    value={slotLabel}
                                    onChange={event => setSlotLabel(event.target.value)}
                                    placeholder="Ej. Tutor 1"
                                    maxLength={40}
                                    disabled={isMutating}
                                />
                                <div className="flex flex-wrap gap-1.5">
                                    {SLOT_PRESETS.map(preset => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setSlotLabel(preset)}
                                            className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                                                slotLabel.trim().toLowerCase() === preset.toLowerCase()
                                                    ? 'border-primary-500 bg-primary-50 font-medium text-primary-700'
                                                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
                                            }`}
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="invitation-ttl-days">
                                    Caducidad ({MIN_INVITATION_TTL_DAYS}–{MAX_INVITATION_TTL_DAYS} días)
                                </Label>
                                <select
                                    id="invitation-ttl-days"
                                    value={ttlDays}
                                    onChange={event => setTtlDays(Number(event.target.value))}
                                    disabled={isMutating}
                                    className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                >
                                    {TTL_OPTIONS.map(days => (
                                        <option key={days} value={days}>
                                            {days} días {days === DEFAULT_INVITATION_TTL_DAYS ? '(recomendado)' : ''}
                                        </option>
                                    ))}
                                </select>
                                {pendingMatchingSlot && (
                                    <p className="text-xs text-amber-700">
                                        Ya hay un código pendiente para {pendingMatchingSlot.slot_label}; al emitir uno nuevo quedará invalidado.
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <Button type="submit" disabled={isMutating || !slotLabel.trim()}>
                                {isMutating ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Generando...
                                    </>
                                ) : pendingMatchingSlot ? (
                                    'Reemitir código personal'
                                ) : (
                                    'Generar código personal'
                                )}
                            </Button>
                        </div>
                    </form>

                    {isLoading ? (
                        <div className="flex items-center justify-center gap-2 py-6 text-sm text-gray-500">
                            <Loader2 className="h-5 w-5 animate-spin text-primary-600" />
                            Cargando invitaciones y cuentas vinculadas...
                        </div>
                    ) : (
                        <>
                            {/* Linked parent accounts */}
                            <section className="space-y-3">
                                <h4 className="text-sm font-semibold text-gray-900">
                                    Cuentas vinculadas al alumno ({access?.linked_parents.length ?? 0})
                                </h4>
                                {!access || access.linked_parents.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-500">
                                        Todavía no hay ninguna cuenta de padre/madre vinculada a este alumno.
                                    </p>
                                ) : (
                                    <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
                                        {access.linked_parents.map(parent => (
                                            <li
                                                key={parent.parent_id}
                                                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                                            >
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <MailCheck className="h-4 w-4 shrink-0 text-green-600" />
                                                        <span className="truncate text-sm font-semibold text-gray-900">
                                                            {parent.email ?? 'Correo no disponible'}
                                                        </span>
                                                        {parent.invitation_slot_label && (
                                                            <Badge variant="default">
                                                                {parent.invitation_slot_label}
                                                            </Badge>
                                                        )}
                                                        <Badge
                                                            variant={
                                                                parent.email_confirmed_at
                                                                    ? 'success'
                                                                    : 'warning'
                                                            }
                                                        >
                                                            {parent.email_confirmed_at
                                                                ? 'Correo verificado'
                                                                : 'Correo pendiente'}
                                                        </Badge>
                                                    </div>
                                                    <p className="text-xs text-gray-500">
                                                        {parent.full_name ? `${parent.full_name} · ` : ''}
                                                        Vinculado: {formatDateTime(parent.linked_at)}
                                                    </p>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="danger"
                                                    size="sm"
                                                    onClick={() => setLinkToRevoke(parent)}
                                                    disabled={isMutating}
                                                >
                                                    <UserMinus className="mr-1.5 h-4 w-4" />
                                                    Revocar acceso
                                                </Button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>

                            {/* Revoke confirmation inline box */}
                            {linkToRevoke && (
                                <div
                                    role="alertdialog"
                                    aria-label="Confirmar revocación de cuenta"
                                    className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4"
                                >
                                    <p className="text-sm font-medium text-red-900">
                                        ¿Revocar de inmediato el acceso de{' '}
                                        <strong>{linkToRevoke.email ?? linkToRevoke.parent_id}</strong> a{' '}
                                        <strong>{child.first_name} {child.last_name}</strong>?
                                    </p>
                                    <p className="text-xs text-red-800">
                                        La relación padre/alumno se eliminará al instante en la base de datos y dejará de ver los datos del menor.
                                    </p>
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setLinkToRevoke(null)}
                                            disabled={isMutating}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="danger"
                                            onClick={() => void handleConfirmRevokeLink()}
                                            disabled={isMutating}
                                        >
                                            {isMutating ? 'Revocando...' : 'Confirmar revocación'}
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* Invitation traceability history */}
                            <section className="space-y-3">
                                <h4 className="text-sm font-semibold text-gray-900">
                                    Historial de códigos personales ({access?.invitations.length ?? 0})
                                </h4>
                                {!access || access.invitations.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-500">
                                        No se han emitido códigos personales para este alumno todavía.
                                    </p>
                                ) : (
                                    <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
                                        {access.invitations.map(invitation => {
                                            const meta = getInvitationStatusMeta(
                                                invitation.status,
                                                invitation.link_revoked_at,
                                            );
                                            const canReissue = invitation.status !== 'consumed';
                                            return (
                                                <li
                                                    key={invitation.id}
                                                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                                                >
                                                    <div className="space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-sm font-semibold text-gray-900">
                                                                {invitation.slot_label}
                                                            </span>
                                                            <Badge variant={meta.variant}>
                                                                {meta.label}
                                                            </Badge>
                                                        </div>
                                                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-gray-500">
                                                            <span>Emitido: {formatDateTime(invitation.created_at)}</span>
                                                            <span>Caduca: {formatDateTime(invitation.expires_at)}</span>
                                                            {invitation.consumed_at && (
                                                                <span className="font-medium text-gray-700">
                                                                    Canjeado: {formatDateTime(invitation.consumed_at)} ·{' '}
                                                                    {invitation.consumed_by_email ?? 'sin correo'}
                                                                </span>
                                                            )}
                                                            {invitation.revoked_at && (
                                                                <span>Revocado: {formatDateTime(invitation.revoked_at)}</span>
                                                            )}
                                                            {invitation.link_revoked_at && (
                                                                <span className="text-red-700">
                                                                    Acceso revocado: {formatDateTime(invitation.link_revoked_at)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap gap-2">
                                                        {invitation.status === 'pending' && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                                                onClick={() => void handleRevokeInvitation(invitation)}
                                                                disabled={isMutating}
                                                            >
                                                                <Ban className="mr-1.5 h-3.5 w-3.5" />
                                                                Revocar
                                                            </Button>
                                                        )}
                                                        {canReissue && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() =>
                                                                    void handleIssueCode(invitation.slot_label, ttlDays)
                                                                }
                                                                disabled={isMutating}
                                                            >
                                                                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                                                Reemitir
                                                            </Button>
                                                        )}
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </section>
                        </>
                    )}
                </div>
            </Modal>

            {/* Channel-separated printable slip (personal code ONLY, never school code) */}
            {showPrintSlip && newlyIssued && (
                <div
                    className="print-preview-overlay fixed inset-0 z-[60] overflow-y-auto bg-gray-100 p-4 sm:p-8"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Carta individual con código personal"
                >
                    <div className="print-preview-toolbar mx-auto mb-4 flex max-w-xl items-center justify-between rounded-lg bg-white p-3 shadow">
                        <h2 className="text-sm font-semibold text-gray-900">
                            Carta individual para entrega en mano (sin código del colegio)
                        </h2>
                        <div className="flex gap-2">
                            <Button size="sm" onClick={() => window.print()}>
                                <Printer className="mr-1.5 h-4 w-4" />
                                Imprimir
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowPrintSlip(false)}
                                aria-label="Cerrar vista de impresión"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>

                    <article className="print-sheet mx-auto max-w-xl rounded-xl border border-gray-300 bg-white p-8 text-gray-900 shadow">
                        <header className="border-b border-gray-200 pb-4">
                            <p className="text-xs font-semibold uppercase tracking-wider text-primary-700">
                                Llum i Taula · Acceso para familias
                            </p>
                            <h1 className="mt-1 text-xl font-bold">
                                Código personal de invitación
                            </h1>
                        </header>

                        <div className="mt-6 space-y-4 text-sm">
                            <div className="grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-4">
                                <div>
                                    <p className="text-xs text-gray-500">Alumno/a</p>
                                    <p className="font-semibold">
                                        {child.first_name} {child.last_name}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-gray-500">Invitación</p>
                                    <p className="font-semibold">{newlyIssued.slot_label}</p>
                                </div>
                            </div>

                            <div className="rounded-lg border-2 border-dashed border-gray-400 p-5 text-center">
                                <p className="text-xs uppercase tracking-wider text-gray-500">
                                    Código personal (un solo uso)
                                </p>
                                <p className="mt-2 font-mono text-3xl font-bold tracking-[0.25em]">
                                    {newlyIssued.code}
                                </p>
                                <p className="mt-2 text-xs text-gray-600">
                                    Caduca el {formatDateOnly(newlyIssued.expires_at)}
                                </p>
                            </div>

                            <div className="space-y-1.5 text-xs leading-relaxed text-gray-700">
                                <p>
                                    <strong>Cómo usarlo:</strong> accede a Llum i Taula Familias e introduce este código personal junto con el <strong>código general del colegio</strong> (comunicado por circular o vía general del centro), tu correo electrónico y una contraseña.
                                </p>
                                <p>
                                    Por seguridad, este código es personal e intransferible y caduca tras un único uso.
                                </p>
                            </div>
                        </div>
                    </article>
                </div>
            )}
        </>
    );
}
