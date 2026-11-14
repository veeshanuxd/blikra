import React, { useState } from 'react';
import { Button } from '../ui/button';
import { EXIFComparisonChart } from './EXIFComparisonChart';
import { FocalLengthHeatmap } from './FocalLengthHeatmap';
import { EXIFRecommendationCard } from './EXIFRecommendationCard';
import { EXIFCompareMode } from './EXIFCompareMode';
import { GitCompare } from 'lucide-react';

interface EXIFInsightPanelProps {
  genre: string;
  currentSettings: {
    aperture: string | null;
    shutter: string | null;
    iso: string | null;
    focalLength: string | null;
  };
  currentPhoto: string;
  currentScore: number;
  focalLengthData?: Array<{ range: string; count: number; percentage: number }> | null;
  previous?: {
    imageUrl: string;
    score: number;
    exif: {
      aperture: string;
      shutter: string;
      iso: string;
      focalLength: string;
    };
  } | null;
  className?: string;
}

export function EXIFInsightPanel({ 
  genre, 
  currentSettings,
  currentPhoto,
  currentScore,
  focalLengthData = null,
  previous = null,
  className = '' 
}: EXIFInsightPanelProps) {
  const [compareMode, setCompareMode] = useState(false);

  const getEXIFAnalysis = () => {
    const apertureVal = currentSettings.aperture ? parseFloat(currentSettings.aperture.replace(/[^\d.]/g, "")) : null;
    const isoVal = currentSettings.iso ? parseInt(currentSettings.iso, 10) : null;
    
    let shutterVal: number | null = null;
    if (currentSettings.shutter?.includes("/")) {
      const parsed = parseInt(currentSettings.shutter.split("/")[1], 10);
      shutterVal = Number.isFinite(parsed) ? parsed : null;
    } else if (currentSettings.shutter) {
      const parsed = parseFloat(currentSettings.shutter);
      shutterVal = parsed > 0 && parsed < 1 ? 1 / parsed : Number.isFinite(parsed) ? parsed : null;
    }

    const focalVal = currentSettings.focalLength ? parseFloat(currentSettings.focalLength) : null;

    const isLandscape = genre === 'Landscape' || genre === 'Nature';
    const isGroup = genre === 'People' || genre === 'Group Portrait';

    const settings: Array<{ name: string; current: string; ideal: string; status: 'good' | 'warning' | 'risk'; tooltip: string }> = [];
    const recommendations: Array<{ setting: string; current: string; suggested: string; reason: string; impact: 'high' | 'medium' }> = [];

    if (currentSettings.shutter && shutterVal != null) {
      let status: 'good' | 'warning' = 'good';
      let tooltip = `Shutter ${currentSettings.shutter} is what the camera recorded.`;
      const ideal = isLandscape ? '1/60s or faster' : '1/200s or faster';
      if (!isLandscape && shutterVal < 200) {
        status = 'warning';
        tooltip = `At ${currentSettings.shutter}, a smile or a gesture can blur. A faster shutter, around 1/200s, freezes people.`;
      }
      if (focalVal != null && shutterVal < focalVal) {
        status = 'warning';
        tooltip = `At ${currentSettings.shutter} with a ${currentSettings.focalLength} lens, the camera itself can shake. A starting point is 1/${Math.round(focalVal)}s or faster.`;
      }
      settings.push({ name: 'Shutter Speed', current: currentSettings.shutter, ideal, status, tooltip });
    }

    if (currentSettings.aperture && apertureVal != null) {
      let status: 'good' | 'warning' = 'good';
      let ideal = 'f/1.8 - f/4';
      let tooltip = `Aperture ${currentSettings.aperture} is what the camera recorded.`;
      if (isLandscape) {
        ideal = 'f/8 - f/11';
        if (apertureVal < 5.6) {
          status = 'warning';
          tooltip = `At ${currentSettings.aperture}, only a thin slice of a landscape stays sharp. f/8 or f/11 keeps near and far together.`;
        }
      } else if (isGroup && apertureVal <= 2.8) {
        ideal = 'f/4 - f/8';
        status = 'warning';
        tooltip = `At ${currentSettings.aperture}, people standing in a row won't all be sharp. f/4 or f/5.6 gives the group a deeper plane of focus.`;
      } else if (!isLandscape && !isGroup && apertureVal > 5.6) {
        status = 'warning';
        tooltip = `At ${currentSettings.aperture}, the background stays almost as sharp as the subject. A wider opening, like f/2.8, softens what is behind them.`;
      }
      settings.push({ name: 'Aperture', current: currentSettings.aperture, ideal, status, tooltip });
      if (status === 'warning') {
        recommendations.push({
          setting: 'Aperture',
          current: currentSettings.aperture,
          suggested: ideal,
          reason: tooltip,
          impact: 'high',
        });
      }
    }

    if (currentSettings.iso && isoVal != null) {
      let status: 'good' | 'warning' = 'good';
      const ideal = isLandscape ? '100 - 200' : '100 - 800';
      let tooltip = `ISO ${currentSettings.iso} is what the camera recorded.`;
      if ((isLandscape && isoVal > 400) || isoVal > 1600) {
        status = 'warning';
        tooltip = `ISO ${currentSettings.iso} can add grain. If you can add light or open the lens, a lower ISO keeps the tones cleaner.`;
      }
      settings.push({ name: 'ISO', current: currentSettings.iso, ideal, status, tooltip });
    }

    if (currentSettings.focalLength && focalVal != null) {
      settings.push({
        name: 'Focal Length',
        current: currentSettings.focalLength,
        ideal: isLandscape ? '14 - 35mm' : isGroup ? '24 - 70mm' : '50 - 135mm',
        status: 'good',
        tooltip: `${currentSettings.focalLength} is the focal length recorded for this frame.`,
      });
    }

    return { settings, recommendations };
  };

  const analysis = getEXIFAnalysis();
  const comparisonSettings = analysis.settings;
  const recommendations = analysis.recommendations;

  // Comparison photos data
  const photo1 = {
    id: '1',
    imageUrl: currentPhoto,
    score: currentScore,
    exif: {
      aperture: currentSettings.aperture ?? 'Missing',
      shutter: currentSettings.shutter ?? 'Missing',
      iso: currentSettings.iso ?? 'Missing',
      focalLength: currentSettings.focalLength ?? 'Missing',
    },
    label: 'Current Photo'
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium">EXIF Insights</h3>
        {previous && (
          <Button
            size="sm"
            variant={compareMode ? 'default' : 'outline'}
            className={compareMode ? 'bg-gradient-to-r from-primary to-accent' : ''}
            onClick={() => setCompareMode(!compareMode)}
          >
            <GitCompare className="h-4 w-4 mr-2" />
            {compareMode ? 'Exit Compare' : 'Compare Session'}
          </Button>
        )}
      </div>

      {compareMode && previous ? (
        <EXIFCompareMode photo1={photo1} photo2={{ id: '2', imageUrl: previous.imageUrl, score: previous.score, exif: previous.exif, label: 'Previous critique' }} />
      ) : (
        <>
          {comparisonSettings.length > 0 && (
            <EXIFComparisonChart
              genre={genre}
              settings={comparisonSettings}
            />
          )}

          {focalLengthData && focalLengthData.some((item) => item.count > 0) && (
            <FocalLengthHeatmap data={focalLengthData} />
          )}

          {recommendations.length > 0 && (
            <EXIFRecommendationCard
              recommendations={recommendations}
              onApplyTip={() => {}}
            />
          )}
        </>
      )}
    </div>
  );
}