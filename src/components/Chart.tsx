import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, IChartApi, CandlestickSeries, LineSeries, HistogramSeries } from 'lightweight-charts';
import { Maximize2, Minimize2, Plus, BarChart2 } from 'lucide-react';
import { ScanResult } from '../lib/types';
import { getChartData } from '../lib/fetchChartData';
import { BacktestPanel } from './BacktestPanel';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ChartProps {
  data: ScanResult | null;
  defaultTimeframe?: string;
  strategy?: string;
  market?: string;
  onNext?: () => void;
  onPrev?: () => void;
  hasNext?: boolean;
  hasPrev?: boolean;
  onBuyStock?: (symbol: string, price?: number) => void;
  onOpenBacktest?: (symbol: string) => void;
}

const TIMEFRAMES = ['1H', '1D', '1W', '1M'];

export function StockChart({ data, defaultTimeframe = '1W', strategy = 'alpha', market = 'stocks', onNext, onPrev, hasNext, hasPrev, onBuyStock, onOpenBacktest }: ChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const rsChartContainerRef = useRef<HTMLDivElement>(null);
  const momChartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const rsChartRef = useRef<IChartApi | null>(null);
  const momChartRef = useRef<IChartApi | null>(null);

  const [timeframe, setTimeframe] = useState(defaultTimeframe);
  const [view, setView] = useState<'chart' | 'backtest'>('chart');
  const [hoverData, setHoverData] = useState<any>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  useEffect(() => {
    setTimeframe(defaultTimeframe);
  }, [defaultTimeframe, data?.symbol]);
  const [chartData, setChartData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (data?.symbol) {
      setLoading(true);
      getChartData(data.symbol, timeframe).then(res => {
        setChartData(res);
        setLoading(false);
      }).catch(err => {
        console.warn("[Chart] Chart data unavailable for symbol:", err?.message || err);
        setLoading(false);
      });
    } else {
      setChartData(null);
    }
  }, [data?.symbol, timeframe]);

  useEffect(() => {
    if (!chartContainerRef.current || !rsChartContainerRef.current || !chartData) return;

    // Create main chart
    const chart = createChart(chartContainerRef.current, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#848e9c' },
      grid: { vertLines: { color: 'transparent' }, horzLines: { color: 'transparent' } },
      timeScale: { timeVisible: timeframe === '1H', borderColor: '#1e222d', rightOffset: 5, fixLeftEdge: true, visible: false },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: '#1e222d' },
      autoSize: true,
    });
    chartRef.current = chart;

    // Create RS indicator chart
    const rsChart = createChart(rsChartContainerRef.current, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#848e9c' },
      grid: { vertLines: { color: 'transparent' }, horzLines: { color: 'transparent' } },
      timeScale: { timeVisible: false, borderColor: '#1e222d', rightOffset: 5, fixLeftEdge: true },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: '#1e222d' },
      autoSize: true,
    });
    rsChartRef.current = rsChart;

    let momChart: IChartApi | null = null;
    if (momChartContainerRef.current) {
      momChart = createChart(momChartContainerRef.current, {
        layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#848e9c' },
        grid: { vertLines: { color: 'transparent' }, horzLines: { color: 'transparent' } },
        timeScale: { timeVisible: timeframe === '1H', borderColor: '#1e222d', rightOffset: 5, fixLeftEdge: true },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: '#1e222d' },
        autoSize: true,
      });
      momChartRef.current = momChart;
    }

    // Candlestick Series
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00ff9d', downColor: '#f44336',
      borderVisible: false, wickUpColor: '#00ff9d', wickDownColor: '#f44336',
    });
    candleSeries.setData(chartData.candleData);

    // Support and Resistance Levels
    const findPivots = (data: any[], type: 'high' | 'low', leftLen: number, rightLen: number) => {
      const pivots = [];
      for (let i = leftLen; i < data.length - rightLen; i++) {
        let isPivot = true;
        const currentVal = type === 'high' ? data[i].high : data[i].low;
        
        for (let j = i - leftLen; j <= i + rightLen; j++) {
          if (i === j) continue;
          const compareVal = type === 'high' ? data[j].high : data[j].low;
          if (type === 'high' && compareVal > currentVal) isPivot = false;
          if (type === 'low' && compareVal < currentVal) isPivot = false;
        }
        
        if (isPivot) {
          pivots.push({ time: data[i].time, value: currentVal });
        }
      }
      return pivots;
    };

    const swingHighs = findPivots(chartData.candleData, 'high', 20, 20);
    const swingLows = findPivots(chartData.candleData, 'low', 20, 20);

    const latestPrice = chartData.candleData[chartData.candleData.length - 1].close;

    // Filter to significant levels near current price
    const nearbyHighs = swingHighs.filter(p => p.value > latestPrice).slice(-2);
    const nearbyLows = swingLows.filter(p => p.value < latestPrice).slice(-2);

    [...nearbyHighs, ...nearbyLows].forEach((pivot, idx) => {
        candleSeries.createPriceLine({
            price: pivot.value,
            color: pivot.value > latestPrice ? 'rgba(244, 67, 54, 0.4)' : 'rgba(0, 255, 157, 0.4)',
            lineWidth: 1 as any,
            lineStyle: 2 as any, // dashed
            axisLabelVisible: true,
            title: pivot.value > latestPrice ? 'Res' : 'Sup',
        });
    });

    // Auto Trendlines
    if (swingHighs.length >= 2) {
       const p1 = swingHighs[swingHighs.length - 2];
       const p2 = swingHighs[swingHighs.length - 1];
       const trendSeries = chart.addSeries(LineSeries, {
           color: 'rgba(244, 67, 54, 0.6)', 
           lineWidth: 1 as any, 
           crosshairMarkerVisible: false, 
           priceLineVisible: false
       });
       trendSeries.setData([p1, p2]);
    }

    if (swingLows.length >= 2) {
       const p1 = swingLows[swingLows.length - 2];
       const p2 = swingLows[swingLows.length - 1];
       const trendSeries = chart.addSeries(LineSeries, {
           color: 'rgba(0, 255, 157, 0.6)', 
           lineWidth: 1 as any, 
           crosshairMarkerVisible: false, 
           priceLineVisible: false
       });
       trendSeries.setData([p1, p2]);
    }

    const addLineSeries = (targetChart: IChartApi, color: string, seriesData: any[], width = 2) => {
        const s = targetChart.addSeries(LineSeries, {
          color, lineWidth: width as any, crosshairMarkerVisible: true, priceLineVisible: false
        });
        s.setData(seriesData);
    };

    // Add EMAs to main
    if (strategy !== 'ema50') {
      addLineSeries(chart, '#2962ff', chartData.ema20); // blue
    }
    
    if (strategy === 'alpha') {
      addLineSeries(chart, '#9c27b0', chartData.ema5, 1);  // purple
      addLineSeries(chart, '#00bcd4', chartData.ema10, 1); // cyan
      addLineSeries(chart, '#ff9800', chartData.ema50); // amber
      addLineSeries(chart, '#ec4899', chartData.ema100); // pink
      addLineSeries(chart, '#f44336', chartData.ema200, 2); // red
    } else if (strategy === 'sangam') {
      addLineSeries(chart, '#ff9800', chartData.ema30); // amber
      addLineSeries(chart, '#ec4899', chartData.ema40); // pink
    } else if (strategy === 'sangam2') {
      addLineSeries(chart, '#ff9800', chartData.ema50); // amber
    } else if (strategy === 'ema50') {
      addLineSeries(chart, '#ff9800', chartData.ema50); // amber
    } else if (strategy === 'sma9') {
      addLineSeries(chart, '#00e676', chartData.sma9Series); // green for sma9
    } else {
      addLineSeries(chart, '#ff9800', chartData.ema50); // amber
      addLineSeries(chart, '#f44336', chartData.ema200, 2); // red
    }

    // Add RS and RS EMA to indicator chart
    const rsSeries = rsChart.addSeries(LineSeries, { color: '#00ff9d', lineWidth: 2, priceLineVisible: false });
    rsSeries.setData(chartData.rsSeries);

    addLineSeries(rsChart, '#ffeb3b', chartData.rsEma, 1);

    let macdHistSeries: any = null;
    let macdLineSeries: any = null;
    let macdSignalSeries: any = null;

    if (momChart) {
      macdHistSeries = momChart.addSeries(HistogramSeries, { 
        color: '#2962ff', priceLineVisible: false 
      });
      const histData = chartData.macdHist.map((d: any) => ({
        time: d.time,
        value: d.value,
        color: d.value >= 0 ? 'rgba(0, 255, 157, 0.5)' : 'rgba(244, 67, 54, 0.5)'
      }));
      macdHistSeries.setData(histData);

      macdLineSeries = momChart.addSeries(LineSeries, { color: '#2962ff', lineWidth: 2, priceLineVisible: false });
      macdLineSeries.setData(chartData.macdLine);
      
      macdSignalSeries = momChart.addSeries(LineSeries, { color: '#ff9800', lineWidth: 2, priceLineVisible: false });
      macdSignalSeries.setData(chartData.macdSignal);

      momChart.timeScale().fitContent();
    }

    chart.timeScale().fitContent();
    rsChart.timeScale().fitContent();

    // Sync scales (basic)
    chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
        if (range) {
          rsChart.timeScale().setVisibleLogicalRange(range);
          if (momChart) momChart.timeScale().setVisibleLogicalRange(range);
        }
    });
    rsChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
        if (range) {
          chart.timeScale().setVisibleLogicalRange(range);
          if (momChart) momChart.timeScale().setVisibleLogicalRange(range);
        }
    });
    if (momChart) {
      momChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
          if (range) {
            chart.timeScale().setVisibleLogicalRange(range);
            rsChart.timeScale().setVisibleLogicalRange(range);
          }
      });
    }

    chart.subscribeCrosshairMove(param => {
      if (param.time && param.seriesData.get(candleSeries)) {
        const data: any = param.seriesData.get(candleSeries);
        setHoverData(data);
      } else {
        setHoverData(null);
      }
      
      if (param.time === undefined || param.point === undefined || param.point.x < 0 || param.point.y < 0) {
        rsChart.clearCrosshairPosition();
        if (momChart) momChart.clearCrosshairPosition();
      } else {
        rsChart.setCrosshairPosition(param.point.x, param.time, rsSeries);
        if (momChart && macdHistSeries) momChart.setCrosshairPosition(param.point.x, param.time, macdHistSeries);
      }
    });
    
    rsChart.subscribeCrosshairMove(param => {
      if (param.time === undefined || param.point === undefined || param.point.x < 0 || param.point.y < 0) {
        chart.clearCrosshairPosition();
        if (momChart) momChart.clearCrosshairPosition();
      } else {
        chart.setCrosshairPosition(param.point.x, param.time, candleSeries);
        if (momChart && macdHistSeries) momChart.setCrosshairPosition(param.point.x, param.time, macdHistSeries);
      }
    });

    if (momChart) {
      momChart.subscribeCrosshairMove(param => {
        if (param.time === undefined || param.point === undefined || param.point.x < 0 || param.point.y < 0) {
          chart.clearCrosshairPosition();
          rsChart.clearCrosshairPosition();
        } else {
          chart.setCrosshairPosition(param.point.x, param.time, candleSeries);
          rsChart.setCrosshairPosition(param.point.x, param.time, rsSeries);
        }
      });
    }

    return () => {
      chart.remove();
      rsChart.remove();
      if (momChart) momChart.remove();
    };
  }, [chartData, timeframe]);

  if (!data) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[#848e9c] text-sm">
        Select a stock to view its chart
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col relative bg-[#131722]", isFullScreen ? "fixed inset-0 z-[100]" : "w-full h-full")}>
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d1017]/50 backdrop-blur-sm">
           <span className="text-[#00ff9d] text-sm font-mono animate-pulse">Loading Data...</span>
        </div>
      )}
      
      <div className="absolute top-2 left-2 md:left-3 z-10 flex items-center gap-1.5 md:gap-4 max-w-[calc(100%-110px)] overflow-x-auto scrollbar-hide py-0.5">
        {isFullScreen && data && (
           <span className="text-white font-bold uppercase tracking-wider text-xs md:text-base mr-1 md:mr-2 truncate shrink-0">{data.name} <span className="text-[#848e9c] text-[10px] ml-1">{data.symbol}</span></span>
        )}
        <div className="flex items-center gap-0.5 md:gap-1 bg-[#1e222d] p-0.5 md:p-1 rounded shrink-0 shadow-sm border border-[#2a2e39]/50">
          {TIMEFRAMES.map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-1.5 md:px-2 py-0.5 text-[10px] md:text-xs font-mono rounded transition-colors ${
                timeframe === tf 
                  ? 'bg-[#00ff9d] text-black font-bold' 
                  : 'text-[#848e9c] hover:text-white hover:bg-[#2a2e39]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
        
        <div className="flex items-center gap-0.5 md:gap-1 bg-[#1e222d] p-0.5 md:p-1 rounded shrink-0 shadow-sm border border-[#2a2e39]/50">
          <button
            onClick={() => setView('chart')}
            className={`px-2 md:px-3 py-0.5 text-[10px] md:text-xs font-mono rounded transition-colors ${
              view === 'chart' ? 'bg-[#2962ff] text-white font-bold' : 'text-[#848e9c] hover:text-white hover:bg-[#2a2e39]'
            }`}
          >
            Chart
          </button>
          <button
            onClick={() => setView('backtest')}
            className={`px-2 md:px-3 py-0.5 text-[10px] md:text-xs font-mono rounded transition-colors ${
              view === 'backtest' ? 'bg-[#2962ff] text-white font-bold' : 'text-[#848e9c] hover:text-white hover:bg-[#2a2e39]'
            }`}
          >
            Backtest
          </button>
          {onOpenBacktest && data && (
            <button
              onClick={() => onOpenBacktest(data.symbol)}
              className="px-2 py-0.5 text-[10px] md:text-xs font-mono rounded text-[#ffaa00] hover:text-white hover:bg-[#ffaa00]/20 hidden sm:flex items-center gap-1 transition-colors"
              title="Open full backtester with risk management and date ranges"
            >
              <BarChart2 className="w-3 h-3" />
              <span>Full Engine</span>
            </button>
          )}
        </div>
      </div>

      <div className="absolute top-2 right-3 z-10 flex items-center gap-2">
        {onBuyStock && data && (
          <button
            onClick={() => onBuyStock(data.symbol, data.weeklyClose)}
            className="px-3 py-1 bg-[#00ff9d] hover:bg-[#00e68d] text-black font-bold text-xs rounded flex items-center gap-1 shadow-md transition-all mr-1"
            title={`Buy ${data.symbol} in Paper Portfolio`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buy Stock</span>
          </button>
        )}
        {isFullScreen && (
          <div className="flex bg-[#1e222d] rounded overflow-hidden shadow-md mr-2">
            <button
              onClick={onPrev}
              disabled={!hasPrev}
              className="text-[#848e9c] hover:text-white disabled:opacity-30 disabled:hover:text-[#848e9c] bg-[#1e222d] hover:bg-[#2a2e39] px-3 py-1 transition-colors border-r border-[#2a2e39]"
              title="Previous Stock"
            >
              ←
            </button>
            <button
              onClick={onNext}
              disabled={!hasNext}
              className="text-[#848e9c] hover:text-white disabled:opacity-30 disabled:hover:text-[#848e9c] bg-[#1e222d] hover:bg-[#2a2e39] px-3 py-1 transition-colors"
              title="Next Stock"
            >
              →
            </button>
          </div>
        )}
        <button
          onClick={() => setIsFullScreen(!isFullScreen)}
          className="p-1.5 bg-[#1e222d] text-[#848e9c] hover:text-white rounded transition-colors"
          title={isFullScreen ? "Minimize" : "Fullscreen"}
        >
          {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      {view === 'backtest' && chartData && data ? (
        <div className="w-full h-full pt-12 overflow-hidden">
          <BacktestPanel chartData={chartData} timeframe={timeframe} selectedStock={data} />
        </div>
      ) : (
        <>
          {hoverData && (
            <div className="absolute top-[48px] left-3 z-10 flex gap-4 text-[10px] font-mono text-[#848e9c] bg-[#1e222d]/80 px-2 py-1 rounded backdrop-blur-sm pointer-events-none">
              <span>O <span className="text-white">{hoverData.open.toFixed(2)}</span></span>
              <span>H <span className="text-white">{hoverData.high.toFixed(2)}</span></span>
              <span>L <span className="text-white">{hoverData.low.toFixed(2)}</span></span>
              <span>C <span className={hoverData.close >= hoverData.open ? "text-[#00ff9d]" : "text-[#f44336]"}>{hoverData.close.toFixed(2)}</span></span>
            </div>
          )}
          <div ref={chartContainerRef} className="w-full flex-[2] min-h-[150px]" />
          
          <div className="px-3 py-1.5 border-t border-b border-[#1e222d] bg-[#0d1017]/80 flex items-center gap-4 shrink-0 shadow-inner">
              <span className="text-[9px] font-bold text-[#d1d4dc] uppercase tracking-wider">
                Indicator: RS(123) vs {market === 'crypto' ? 'BTC-USD' : (market === 'psx' || market === 'halal_psx' || data?.symbol?.endsWith('.KA')) ? 'PAK (PSX)' : (market === 'us' || market === 'us_stocks' || market === 'halal_us') ? 'S&P 500' : 'NIFTY'}
              </span>
              {chartData && (
                <>
                  <span className="text-[9px] text-[#00ff9d] font-mono">Line: {chartData.latestRs?.toFixed(4) || 'N/A'}</span>
                  <span className="text-[9px] text-[#ffeb3b] font-mono">EMA: {chartData.latestRsEma?.toFixed(4) || 'N/A'}</span>
                </>
              )}
          </div>
          
          <div ref={rsChartContainerRef} className="w-full flex-[0.75] min-h-[60px]" />
          
          <div className="px-3 py-1.5 border-t border-b border-[#1e222d] bg-[#0d1017]/80 flex items-center gap-4 shrink-0 shadow-inner">
              <span className="text-[9px] font-bold text-[#d1d4dc] uppercase tracking-wider">Indicator: MACD(42, 43, 43)</span>
          </div>
          <div ref={momChartContainerRef} className="w-full flex-[0.5] min-h-[40px]" />
        </>
      )}
    </div>
  );
}
