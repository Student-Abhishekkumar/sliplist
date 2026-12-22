import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { SlipHeaderEditor, type SlipSaveStatus } from '../components/SlipHeaderEditor';
import { SlipPaper } from '../components/SlipPaper';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useSettingsStore } from '../store/useSettingsStore';
import { useShoppingStore } from '../store/useShoppingStore';
import { useSlipStore } from '../store/useSlipStore';
import { colors, radius, spacing, textStyles } from '../theme';
import { logWarning } from '../utils/errors';
import {
  buildPersonSlip,
  buildSlipFilename,
  buildSlipHeaderData,
  buildTripSlip,
  toSlipHeaderFields,
  type SlipDocument,
  type SlipHeaderFields,
} from '../utils/slip';
import { renderSlipHtml } from '../utils/slipHtml';
import { readSlipLogoDataUri } from '../utils/slipLogo';
import { computeTripSplit } from '../utils/split';
import { toTripSplitInput } from '../utils/splitInput';

type Props = NativeStackScreenProps<TripsStackParamList, 'SlipPreview'>;
type ExportKind = 'pdf' | 'image' | 'whatsapp' | 'print';

const AUTOSAVE_DELAY_MS = 650;

interface FieldValidation {
  valid: boolean;
  titleError: string | null;
  dateError: string | null;
}

function validateSlipFields(fields: SlipHeaderFields): FieldValidation {
  const titleError =
    fields.tripTitle.trim().length === 0 ? t('slip.titleRequired') : null;
  const dateError = Number.isNaN(Date.parse(fields.dateTime)) ? t('slip.dateInvalid') : null;
  return { valid: !titleError && !dateError, titleError, dateError };
}

/**
 * Copy a freshly generated temporary export (from expo-print or view-shot)
 * into the cache directory under a friendly, downloadable filename. Falls back
 * to the original URI if the copy fails for any reason.
 */
async function stageExportFile(uri: string, filename: string): Promise<string> {
  try {
    const source = new File(uri);
    const destination = new File(Paths.cache, filename);
    if (destination.exists) destination.delete();
    await source.copy(destination, { overwrite: true });
    return destination.uri;
  } catch (error) {
    logWarning('slip.stageFile', error);
    return uri;
  }
}

/**
 * Store-style slip preview for the whole trip or one person. The editable
 * header card saves per-trip overrides (debounced), and PDF/image/WhatsApp
 * exports are built from the same anime-pop receipt as the on-screen preview.
 */
export function SlipPreviewScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const clearError = useShoppingStore((state) => state.clearError);
  const header = useCollapsibleHeader();

  const profile = useSettingsStore((state) => state.slipProfile);

  const storeSlip = useSlipStore((state) => state.slip);
  const storeSlipTripId = useSlipStore((state) => state.slipTripId);
  const loadingSlip = useSlipStore((state) => state.loadingSlip);
  const slipError = useSlipStore((state) => state.slipError);
  const loadSlipForTrip = useSlipStore((state) => state.loadSlipForTrip);
  const saveSlip = useSlipStore((state) => state.saveSlip);
  const clearSlipError = useSlipStore((state) => state.clearSlipError);

  const activeSlip = storeSlip && storeSlipTripId === tripId ? storeSlip : null;

  const [loadSettled, setLoadSettled] = useState(false);
  const loadAll = useCallback(async () => {
    await Promise.allSettled([loadShopping(tripId), loadSlipForTrip(tripId)]);
  }, [loadShopping, loadSlipForTrip, tripId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadAll().finally(() => {
        if (active) setLoadSettled(true);
      });
      return () => {
        active = false;
      };
    }, [loadAll]),
  );

  const retryLoad = useCallback(() => {
    setLoadSettled(false);
    void loadAll().finally(() => setLoadSettled(true));
  }, [loadAll]);

  const shopping = data?.trip.id === tripId ? data : null;
  const split = useMemo(() => {
    if (!shopping) return null;
    return computeTripSplit(toTripSplitInput(shopping));
  }, [shopping]);

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(
    route.params.personId ?? null,
  );
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const slipRef = useRef<ComponentRef<typeof View>>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (route.params.personId) {
      setSelectedPersonId(route.params.personId);
    }
  }, [route.params.personId]);

  // If the selected person disappeared (deleted/merged), fall back to the whole trip.
  useEffect(() => {
    if (!shopping || !selectedPersonId) return;
    if (!shopping.people.some((person) => person.id === selectedPersonId)) {
      setSelectedPersonId(null);
    }
  }, [shopping, selectedPersonId]);

  // Editable header state + autosave bookkeeping.
  const [fields, setFields] = useState<SlipHeaderFields | null>(null);
  const fieldsRef = useRef<SlipHeaderFields | null>(null);
  const [saveStatus, setSaveStatus] = useState<SlipSaveStatus>('idle');
  const editVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const initializedSlipIdRef = useRef<string | null>(null);
  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const exportLockRef = useRef(false);
  const leavingRef = useRef(false);
  const awaitingLeaveRef = useRef(false);

  useEffect(() => {
    initializedSlipIdRef.current = null;
    fieldsRef.current = null;
    editVersionRef.current = 0;
    savedVersionRef.current = 0;
    setFields(null);
    setSaveStatus('idle');
    setExportError(null);
  }, [tripId]);

  // Seed the editor once from the persisted slip; later saves update the store
  // but never overwrite in-progress edits.
  useEffect(() => {
    if (!activeSlip) return;
    if (initializedSlipIdRef.current === activeSlip.id) return;
    initializedSlipIdRef.current = activeSlip.id;
    const next = toSlipHeaderFields(activeSlip);
    fieldsRef.current = next;
    editVersionRef.current = 0;
    savedVersionRef.current = 0;
    setFields(next);
    setSaveStatus('idle');
  }, [activeSlip]);

  const buildDocument = useCallback(
    (headerFields: SlipHeaderFields): SlipDocument | null => {
      if (!shopping || !split || !activeSlip) return null;

      const personRecord = selectedPersonId
        ? shopping.people.find((person) => person.id === selectedPersonId) ?? null
        : null;
      const personSplit = selectedPersonId
        ? split.people.find((person) => person.personId === selectedPersonId) ?? null
        : null;
      const person =
        personRecord && personSplit
          ? { name: personSplit.personName, phone: personRecord.phone }
          : null;

      const header = buildSlipHeaderData(headerFields, {
        slipNo: activeSlip.slipNo,
        person,
        upiId: profile.upiId,
      });

      if (person && personSplit) {
        // Only count unpriced items this person actually requested.
        const unpricedItemCount = shopping.items.filter(
          (item) =>
            item.pricePaise <= 0 &&
            item.participants.some((participant) => participant.personId === personSplit.personId),
        ).length;
        return buildPersonSlip({
          tripTitle: headerFields.tripTitle,
          tripDate: shopping.trip.date,
          person: personSplit,
          roundOffMode: shopping.trip.roundOffMode,
          unpricedItemCount,
          generatedAt: activeSlip.createdAt,
          header,
        });
      }

      const unpricedItemCount = shopping.items.filter((item) => item.pricePaise <= 0).length;
      return buildTripSlip({
        tripTitle: headerFields.tripTitle,
        tripDate: shopping.trip.date,
        purchases: shopping.items.map((item) => ({
          name: item.name,
          unit: item.unit,
          qtyMilli: item.totalQtyMilli,
          pricePaise: item.pricePaise,
          participantNames: item.participants.map((participant) => participant.personName),
        })),
        extras: shopping.extras.map((extra) => ({
          label: extra.label,
          amountPaise: extra.amountPaise,
        })),
        split,
        roundOffMode: shopping.trip.roundOffMode,
        generatedAt: activeSlip.createdAt,
        header,
      });
    },
    [shopping, split, activeSlip, selectedPersonId, profile.upiId],
  );

  const receiptDocument = useMemo(
    () => (fields ? buildDocument(fields) : null),
    [fields, buildDocument],
  );

  const selectedPersonName = useMemo(() => {
    if (!selectedPersonId || !shopping) return null;
    return (
      shopping.people.find((person) => person.id === selectedPersonId)?.name ?? null
    );
  }, [selectedPersonId, shopping]);

  const runSave = useCallback((): Promise<boolean> => {
    const task = saveQueueRef.current.then(async () => {
      const snapshot = fieldsRef.current;
      if (!snapshot) return true;
      if (editVersionRef.current <= savedVersionRef.current) return true;
      if (!validateSlipFields(snapshot).valid) return false;

      const version = editVersionRef.current;
      if (mountedRef.current) setSaveStatus('saving');
      const updated = await saveSlip(tripId, snapshot);
      if (!updated) {
        if (mountedRef.current) setSaveStatus('idle');
        return false;
      }
      if (savedVersionRef.current < version) savedVersionRef.current = version;
      if (mountedRef.current) {
        setSaveStatus(editVersionRef.current === version ? 'saved' : 'idle');
      }
      return true;
    });

    const guarded = task.catch((saveFailure) => {
      logWarning('slip.save', saveFailure);
      if (mountedRef.current) setSaveStatus('idle');
      return false;
    });
    saveQueueRef.current = guarded;
    return guarded;
  }, [saveSlip, tripId]);

  const handleFieldsChange = useCallback((next: SlipHeaderFields) => {
    fieldsRef.current = next;
    editVersionRef.current += 1;
    setFields(next);
    setSaveStatus('idle');
    setExportError(null);
    if (useSlipStore.getState().slipError) {
      useSlipStore.getState().clearSlipError();
    }
  }, []);

  // Debounced autosave while editing valid details.
  useEffect(() => {
    if (!fields || !activeSlip) return;
    if (!validateSlipFields(fields).valid) return;
    if (editVersionRef.current <= savedVersionRef.current) return;
    const timer = setTimeout(() => {
      void runSave();
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [fields, activeSlip, runSave]);

  // Best-effort flush if the screen goes away without a beforeRemove event.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const snapshot = fieldsRef.current;
      if (!snapshot) return;
      if (editVersionRef.current <= savedVersionRef.current) return;
      if (!validateSlipFields(snapshot).valid) return;
      void runSave();
    };
  }, [runSave]);

  // Flush pending header edits before navigating away (back button/swipe/gesture).
  useEffect(() => {
    return navigation.addListener('beforeRemove', (event) => {
      if (leavingRef.current) return;
      if (awaitingLeaveRef.current) {
        event.preventDefault();
        return;
      }
      const snapshot = fieldsRef.current;
      const dirty = Boolean(snapshot) && editVersionRef.current > savedVersionRef.current;
      if (!dirty) return;
      event.preventDefault();
      awaitingLeaveRef.current = true;
      void runSave().then((saved) => {
        awaitingLeaveRef.current = false;
        if (!saved) return;
        leavingRef.current = true;
        navigation.dispatch(event.data.action);
      });
    });
  }, [navigation, runSave]);

  const prepareExport = useCallback(async (): Promise<boolean> => {
    const snapshot = fieldsRef.current;
    if (!snapshot) return false;
    if (!validateSlipFields(snapshot).valid) {
      setExportError(t('slip.invalidDetails'));
      return false;
    }
    return runSave();
  }, [runSave]);

  const sharePdf = useCallback(async () => {
    if (exportLockRef.current) return;
    exportLockRef.current = true;
    setExportError(null);
    setExporting('pdf');
    try {
      if (!(await prepareExport())) return;
      const snapshot = fieldsRef.current;
      const activeDoc = snapshot ? buildDocument(snapshot) : null;
      if (!activeDoc) {
        setExportError(t('slip.exportError'));
        return;
      }
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        setExportError(t('slip.sharingUnavailable'));
        return;
      }
      const logoDataUri =
        !activeDoc.header.hideFlags.logo && activeDoc.header.logoUri
          ? await readSlipLogoDataUri(activeDoc.header.logoUri)
          : null;
      const { uri } = await Print.printToFileAsync({
        html: renderSlipHtml(activeDoc, { logoDataUri }),
      });
      const staged = await stageExportFile(uri, buildSlipFilename(activeDoc, 'pdf'));
      await Sharing.shareAsync(staged, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: t('slip.pdfDialogTitle'),
      });
    } catch (err) {
      logWarning('slip.pdf', err);
      setExportError(t('slip.exportError'));
    } finally {
      exportLockRef.current = false;
      setExporting(null);
    }
  }, [buildDocument, prepareExport]);

  const printSlip = useCallback(async () => {
    if (exportLockRef.current) return;
    exportLockRef.current = true;
    setExportError(null);
    setExporting('print');
    try {
      if (!(await prepareExport())) return;
      const snapshot = fieldsRef.current;
      const activeDoc = snapshot ? buildDocument(snapshot) : null;
      if (!activeDoc) {
        setExportError(t('slip.exportError'));
        return;
      }
      const logoDataUri =
        !activeDoc.header.hideFlags.logo && activeDoc.header.logoUri
          ? await readSlipLogoDataUri(activeDoc.header.logoUri)
          : null;
      await Print.printAsync({
        html: renderSlipHtml(activeDoc, { logoDataUri }),
      });
    } catch (err) {
      logWarning('slip.print', err);
      setExportError(t('slip.exportError'));
    } finally {
      exportLockRef.current = false;
      setExporting(null);
    }
  }, [buildDocument, prepareExport]);

  const shareReceiptPng = useCallback(
    async (kind: 'image' | 'whatsapp') => {
      if (exportLockRef.current) return;
      exportLockRef.current = true;
      setExportError(null);
      setExporting(kind);
      try {
        if (!(await prepareExport())) return;
        const snapshot = fieldsRef.current;
        const activeDoc = snapshot ? buildDocument(snapshot) : null;
        if (!activeDoc) {
          setExportError(t('slip.exportError'));
          return;
        }
        if (!slipRef.current) {
          setExportError(t('slip.exportError'));
          return;
        }
        const available = await Sharing.isAvailableAsync();
        if (!available) {
          setExportError(t('slip.sharingUnavailable'));
          return;
        }
        const uri = await captureRef(slipRef, {
          format: 'png',
          result: 'tmpfile',
          quality: 1,
        });
        const staged = await stageExportFile(uri, buildSlipFilename(activeDoc, 'png'));
        await Sharing.shareAsync(staged, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: t(
            kind === 'whatsapp' ? 'slip.whatsappDialogTitle' : 'slip.imageDialogTitle',
          ),
        });
      } catch (err) {
        logWarning(kind === 'whatsapp' ? 'slip.whatsapp' : 'slip.image', err);
        setExportError(t('slip.exportError'));
      } finally {
        exportLockRef.current = false;
        setExporting(null);
      }
    },
    [buildDocument, prepareExport],
  );

  if (!shopping || !split || !activeSlip || !fields || !receiptDocument) {
    const stillLoading = !loadSettled || loading || loadingSlip;
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={t('slip.title')} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {stillLoading ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              {error ? <ErrorBanner message={error} onRetry={retryLoad} /> : null}
              {slipError ? <ErrorBanner message={slipError} onRetry={retryLoad} /> : null}
              <EmptyState
                icon="receipt-outline"
                title={t('slip.notFoundTitle')}
                message={t('slip.notFoundMessage')}
                actionLabel={t('common.back')}
                actionIcon="arrow-back-outline"
                onAction={() => navigation.goBack()}
              />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  if (shopping.people.length === 0) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader
            title={t('slip.title')}
            subtitle={shopping.trip.title}
            onBack={() => navigation.goBack()}
          />
        </ContentContainer>
        <View style={styles.centered}>
          <EmptyState
            icon="receipt-outline"
            title={t('split.emptyTitle')}
            message={t('split.emptyMessage')}
            actionLabel={t('split.emptyAction')}
            onAction={() => navigation.goBack()}
          />
        </View>
      </Screen>
    );
  }

  const validation = validateSlipFields(fields);
  const bannerMessage = exportError ?? slipError ?? error;
  const dismissBanner = () => {
    if (exportError) setExportError(null);
    else if (slipError) clearSlipError();
    else clearError();
  };
  const isExporting = exporting !== null;

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('slip.title')}
        subtitle={shopping.trip.title}
        onBack={() => navigation.goBack()}
      />

      {bannerMessage ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={bannerMessage} onDismiss={dismissBanner} />
        </ContentContainer>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
      >
        <ContentContainer style={styles.content}>
          <SlipHeaderEditor
            slipNo={activeSlip.slipNo}
            fields={fields}
            onChange={handleFieldsChange}
            titleError={validation.titleError}
            dateError={validation.dateError}
            selectedPersonName={selectedPersonName}
            upiId={profile.upiId}
            status={saveStatus}
            disabled={isExporting}
          />

          <View style={styles.modeBar}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.modeContent}
            >
              <Chip
                label={t('slip.modeTrip')}
                selected={selectedPersonId === null}
                onPress={() => setSelectedPersonId(null)}
                disabled={isExporting}
              />
              {shopping.people.map((person) => (
                <Chip
                  key={person.id}
                  label={person.name}
                  selected={selectedPersonId === person.id}
                  onPress={() => setSelectedPersonId(person.id)}
                  disabled={isExporting}
                />
              ))}
            </ScrollView>
          </View>

          <View style={styles.paperWrap}>
            <View style={styles.paperFrame}>
              <SlipPaper ref={slipRef} document={receiptDocument} />
            </View>
            <Text style={styles.hint}>{t('slip.exportHint')}</Text>
          </View>
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <View style={styles.dockRow}>
          <Button
            label={t('slip.shareImage')}
            variant="secondary"
            icon="image-outline"
            onPress={() => void shareReceiptPng('image')}
            loading={exporting === 'image'}
            disabled={isExporting}
            fullWidth={false}
            style={styles.dockButton}
          />
          <Button
            label={t('slip.sharePdf')}
            variant="secondary"
            icon="document-text-outline"
            onPress={() => void sharePdf()}
            loading={exporting === 'pdf'}
            disabled={isExporting}
            fullWidth={false}
            style={styles.dockButton}
          />
        </View>
        <Button
          label={t('slip.printSlip')}
          icon="print-outline"
          onPress={() => void printSlip()}
          loading={exporting === 'print'}
          disabled={isExporting}
          testID="slip-print"
        />
        <Button
          label={t('slip.shareWhatsApp')}
          variant="secondary"
          icon="logo-whatsapp"
          onPress={() => void shareReceiptPng('whatsapp')}
          loading={exporting === 'whatsapp'}
          disabled={isExporting}
        />
      </BottomDock>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  stateWrap: {
    width: '100%',
    maxWidth: 760,
    gap: spacing.md,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  modeBar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    paddingBottom: spacing.sm,
  },
  modeContent: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  paperWrap: {
    gap: spacing.md,
  },
  paperFrame: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  hint: {
    ...textStyles.caption,
    textAlign: 'center',
    maxWidth: 380,
    alignSelf: 'center',
  },
  dockRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dockButton: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});
