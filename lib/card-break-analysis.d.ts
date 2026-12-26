import type {FieldProvenHistoryDay} from './field-proven-product-state.js';
export declare function analyzeCardBreaks(days: readonly FieldProvenHistoryDay[], options?: {cutoffIso?: string; recordsMissing?: boolean}): {
 findings: {startDate:string;startMinute:number;date:string;endMinute:number;drivingMinutes:number;excessMinutes:number;minimumExcessMinutes:number;status:'exceedance'|'review'}[];
 incomplete:boolean;
};
