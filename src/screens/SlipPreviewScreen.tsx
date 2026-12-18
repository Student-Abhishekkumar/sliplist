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
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { SlipPaper } from '../components/SlipPaper';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useShoppingStore } from '../store/useShoppingStore';
import { colors, spacing, textStyles } from '../theme';
import { logWarning } from '../utils/errors';
import { buildPersonSlip, buildSlipFilename, buildTripSlip } from '../utils/slip';
import { renderSlipHtml } from '../utils/slipHtml';
import { computeTripSplit } from '../utils/split';

type Props = NativeStackScreenProps<TripsStackParamList, 'SlipPreview'>;
type ExportKind = 'pdf' | 'image';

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

/** Store-style slip preview for the whole trip or one person, with PDF/image share. */
export function SlipPreviewScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const clearError = useShoppingStore((state) => state.clearError);

  const [loadSettled, setLoadSettled] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadShopping(tripId).finally(() => {
        if (active) setLoadSettled(true);
      });
      return () => {
        active = false;
      };
    }, [loadShopping, tripId]),
  );

  const shopping = data?.trip.id === tripId ? data : null;
  const split = useMemo(() => {
    if (!shopping) return null;
    return computeTripSplit({
      people: shopping.people.map((person) => ({ id: person.id, name: person.name })),
      purchases: shopping.items.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        pricePaise: item.pricePaise,
        participants: item.participants.map((participant) => ({
          personId: participant.personId,
          qtyMilli: participant.qtyMilli,
        })),
      })),
      extraChargesPaise: shopping.trip.extraChargesPaise,
      roundOffMode: shopping.trip.roundOffMode,
    });
  }, [shopping]);

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(
    route.params.personId ?? null,
  );
  const [generatedAt] = useState(() => new Date().toISOString());
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const slipRef = useRef<ComponentRef<typeof View>>(null);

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

  const slip = useMemo(() => {
    if (!shopping || !split) return null;
    const unpricedItemCount = shopping.items.filter((item) => item.pricePaise <= 0).length;
    const selectedPerson = selectedPersonId
      ? split.people.find((person) => person.personId === selectedPersonId)
      : undefined;

    if (selectedPerson) {
      return buildPersonSlip({
        tripTitle: shopping.trip.title,
        tripDate: shopping.trip.date,
        person: selectedPerson,
        roundOffMode: shopping.trip.roundOffMode,
        unpricedItemCount,
        generatedAt,
      });
    }

    return buildTripSlip({
      tripTitle: shopping.trip.title,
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
      generatedAt,
    });
  }, [shopping, split, selectedPersonId, generatedAt]);

  const sharePdf = useCallback(async () => {
    if (!slip || exporting !== null) return;
    setExportError(null);
    setExporting('pdf');
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        setExportError(t('slip.sharingUnavailable'));
        return;
      }
      const { uri } = await Print.printToFileAsync({ html: renderSlipHtml(slip) });
      const staged = await stageExportFile(uri, buildSlipFilename(slip, 'pdf'));
      await Sharing.shareAsync(staged, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: t('slip.pdfDialogTitle'),
      });
    } catch (err) {
      logWarning('slip.pdf', err);
      setExportError(t('slip.exportError'));
    } finally {
      setExporting(null);
    }
  }, [slip, exporting]);

  const shareImage = useCallback(async () => {
    if (!slip || exporting !== null) return;
    if (!slipRef.current) {
      setExportError(t('slip.exportError'));
      return;
    }
    setExportError(null);
    setExporting('image');
    try {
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
      const staged = await stageExportFile(uri, buildSlipFilename(slip, 'png'));
      await Sharing.shareAsync(staged, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t('slip.imageDialogTitle'),
      });
    } catch (err) {
      logWarning('slip.image', err);
      setExportError(t('slip.exportError'));
    } finally {
      setExporting(null);
    }
  }, [slip, exporting]);

  if (!shopping || !split || !slip) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={t('slip.title')} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {loading || (!loadSettled && !error) ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              {error ? (
                <ErrorBanner message={error} onRetry={() => void loadShopping(tripId)} />
              ) : null}
              <EmptyState
                icon="receipt-outline"
                title={t('slip.notFoundTitle')}
                message={t('slip.notFoundMessage')}
                actionLabel={t('common.back')}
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

  const bannerMessage = exportError ?? error;
  const dismissBanner = () => {
    if (exportError) setExportError(null);
    else clearError();
  };

  return (
    <Screen>
      <ContentContainer>
        <ScreenHeader
          title={t('slip.title')}
          subtitle={shopping.trip.title}
          onBack={() => navigation.goBack()}
        />
      </ContentContainer>

      {bannerMessage ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={bannerMessage} onDismiss={dismissBanner} />
        </ContentContainer>
      ) : null}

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
            disabled={exporting !== null}
          />
          {shopping.people.map((person) => (
            <Chip
              key={person.id}
              label={person.name}
              selected={selectedPersonId === person.id}
              onPress={() => setSelectedPersonId(person.id)}
              disabled={exporting !== null}
            />
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ContentContainer style={styles.paperWrap}>
          <View style={styles.paperFrame}>
            <SlipPaper ref={slipRef} document={slip} />
          </View>
          <Text style={styles.hint}>{t('slip.exportHint')}</Text>
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <View style={styles.dockRow}>
          <Button
            label={t('slip.shareImage')}
            variant="secondary"
            icon="image-outline"
            onPress={() => void shareImage()}
            loading={exporting === 'image'}
            disabled={exporting !== null}
            fullWidth={false}
            style={styles.dockButton}
          />
          <Button
            label={t('slip.sharePdf')}
            icon="document-text-outline"
            onPress={() => void sharePdf()}
            loading={exporting === 'pdf'}
            disabled={exporting !== null}
            fullWidth={false}
            style={styles.dockButton}
          />
        </View>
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
    maxWidth: 680,
    gap: spacing.md,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  modeBar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.sm,
  },
  modeContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingVertical: 2,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  paperWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  paperFrame: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: colors.border,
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
