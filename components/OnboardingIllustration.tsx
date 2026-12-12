import { Image, ImageSource } from "expo-image";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image as RNImage,
  View,
  useWindowDimensions,
} from "react-native";

export type OnboardingIllustrationSource = ImageSource | number;

interface OnboardingIllustrationProps {
  source: OnboardingIllustrationSource;
  preloadSources?: readonly OnboardingIllustrationSource[];
  accessibilityLabel: string;
  errorLogPrefix: string;
}

const prefetchedUris = new Set<string>();

function resolveIllustrationUri(
  source: OnboardingIllustrationSource,
): string | null {
  if (typeof source === "number") {
    if (typeof RNImage.resolveAssetSource !== "function") {
      return null;
    }
    return RNImage.resolveAssetSource(source)?.uri ?? null;
  }
  if (typeof source === "string") {
    return source || null;
  }
  if (source && typeof source === "object" && source.uri) {
    return source.uri;
  }
  return null;
}

/**
 * Sequentially prefetches onboarding illustrations into memory and disk cache
 * so upcoming steps do not compete with the active illustration for bandwidth.
 */
export async function prefetchOnboardingIllustrations(
  sources: readonly OnboardingIllustrationSource[],
  options?: { isCancelled?: () => boolean },
): Promise<void> {
  for (const item of sources) {
    if (options?.isCancelled?.()) {
      return;
    }

    const uri = resolveIllustrationUri(item);
    if (!uri || prefetchedUris.has(uri)) {
      continue;
    }

    try {
      const prefetched = await Image.prefetch(uri, "memory-disk");
      if (prefetched) {
        prefetchedUris.add(uri);
      }
    } catch {
      // Best-effort warmup; active <Image> still loads normally on demand.
    }
  }
}

/**
 * Full-bleed edge-to-edge hero GIF container for onboarding screens.
 */
export function OnboardingIllustration({
  source,
  preloadSources,
  accessibilityLabel,
  errorLogPrefix,
}: OnboardingIllustrationProps) {
  const { height: windowHeight } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const illustrationHeight = Math.round(windowHeight * (2 / 3));
  const [settledSource, setSettledSource] =
    useState<OnboardingIllustrationSource | null>(null);

  const isLoading = settledSource !== source;
  const isDark = colorScheme === "dark";

  useEffect(() => {
    if (!preloadSources?.length || isLoading) {
      return;
    }

    const activeUri = resolveIllustrationUri(source);
    if (activeUri) {
      prefetchedUris.add(activeUri);
    }

    let cancelled = false;
    const currentIndex = preloadSources.indexOf(source);
    const upcomingSources =
      currentIndex >= 0
        ? [
            ...preloadSources.slice(currentIndex + 1),
            ...preloadSources.slice(0, currentIndex),
          ]
        : preloadSources.filter((item) => item !== source);

    void prefetchOnboardingIllustrations(upcomingSources, {
      isCancelled: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [isLoading, preloadSources, source]);

  return (
    <View
      style={{ height: illustrationHeight, width: "100%" }}
      className="overflow-hidden bg-[#F6F2E9] mb-5"
    >
      <Image
        source={source}
        style={{ width: "100%", height: "100%" }}
        contentFit="cover"
        contentPosition="center"
        cachePolicy="memory-disk"
        priority="high"
        loading="eager"
        allowDownscaling={true}
        autoplay={true}
        transition={150}
        accessibilityLabel={accessibilityLabel}
        onLoadEnd={() => setSettledSource(source)}
        onError={(event) => console.warn(errorLogPrefix, event.error)}
      />

      {isLoading && (
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center bg-[#F6F2E9]"
        >
          <ActivityIndicator
            size="large"
            color={isDark ? "#e08b65" : "#5C4033"}
          />
        </View>
      )}
    </View>
  );
}
