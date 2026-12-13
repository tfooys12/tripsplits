import { jsPDF } from 'jspdf';
import {
  Expense,
  SettlementRecord,
  Trip,
  TripParticipant,
} from '../types';
import {
  calculateOptimalSettlements,
  calculateParticipantBalances,
  paiseToRupees,
} from './calculations';

/**
 * Format currency for PDF using ASCII "Rs. X,XXX.XX" to ensure 100% universal font
 * compatibility in standard PDF engines (avoiding missing glyph issues with standard Helvetica).
 */
export function formatPdfCurrency(paise: number, showSign: boolean = false): string {
  const isNegative = paise < 0;
  const absRupees = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: absRupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(absRupees);

  if (showSign) {
    if (paise > 0) return `+Rs. ${formatted}`;
    if (paise < 0) return `-Rs. ${formatted}`;
    return `Rs. ${formatted}`;
  }
  return isNegative ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

export function exportTripToCsv(
  trip: Trip,
  participants: TripParticipant[],
  expenses: Expense[],
  settlements: SettlementRecord[]
): void {
  const pMap = new Map(participants.map((p) => [p.id, p.name]));

  const rows: string[][] = [
    ['Trip Name', trip.title],
    ['Destination', trip.destination],
    ['Dates', `${trip.startDate || 'N/A'} to ${trip.endDate || 'N/A'}`],
    ['Exported At', new Date().toLocaleString()],
    [],
    ['--- EXPENSES ---'],
    ['Date', 'Title', 'Category', 'Paid By', 'Amount (INR)', 'Split Method', 'Split Details'],
  ];

  expenses.forEach((e) => {
    const splitDetails = e.splits
      .map((s) => `${pMap.get(s.participantId) || 'Unknown'}: Rs. ${paiseToRupees(s.sharePaise)}`)
      .join(' | ');

    rows.push([
      new Date(e.date).toLocaleDateString(),
      `"${e.title.replace(/"/g, '""')}"`,
      e.category,
      pMap.get(e.paidByParticipantId) || 'Unknown',
      paiseToRupees(e.amountPaise).toFixed(2),
      e.splitMethod,
      `"${splitDetails.replace(/"/g, '""')}"`,
    ]);
  });

  rows.push([]);
  rows.push(['--- FINANCIAL SUMMARY ---']);
  rows.push(['Participant', 'Paid (INR)', 'Share (INR)', 'Net Balance (INR)', 'Status']);

  const { financials } = calculateParticipantBalances(participants, expenses, settlements);
  financials.forEach((f) => {
    rows.push([
      f.name,
      paiseToRupees(f.paidPaise).toFixed(2),
      paiseToRupees(f.sharePaise).toFixed(2),
      paiseToRupees(f.netBalancePaise).toFixed(2),
      f.status,
    ]);
  });

  if (settlements.length > 0) {
    rows.push([]);
    rows.push(['--- SETTLEMENTS RECORDED ---']);
    rows.push(['Date', 'From', 'To', 'Amount (INR)', 'Status']);
    settlements.forEach((s) => {
      rows.push([
        s.completedAt ? new Date(s.completedAt).toLocaleDateString() : 'Pending',
        pMap.get(s.fromParticipantId) || 'Unknown',
        pMap.get(s.toParticipantId) || 'Unknown',
        paiseToRupees(s.amountPaise).toFixed(2),
        s.isCompleted ? 'Completed' : 'Pending',
      ]);
    });
  }

  const csvContent = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${trip.title.toLowerCase().replace(/\s+/g, '_')}_expenses.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportTripToPdf(
  trip: Trip,
  participants: TripParticipant[],
  expenses: Expense[],
  settlements: SettlementRecord[]
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const pMap = new Map(participants.map((p) => [p.id, p.name]));

  const { financials, totalTripExpenditurePaise, totalSettledPaise } = calculateParticipantBalances(
    participants,
    expenses,
    settlements
  );
  const suggested = calculateOptimalSettlements(financials);

  let y = margin;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin - 12) {
      doc.addPage();
      y = margin;
      drawHeader(false);
    }
  };

  const drawHeader = (isFirstPage: boolean) => {
    // Top banner bar
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(margin, y, contentWidth, isFirstPage ? 28 : 12, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 14 : 9);
    doc.text('TRIPSPLIT  |  EXPENSE & SETTLEMENT REPORT', margin + 6, y + (isFirstPage ? 11 : 8));

    if (isFirstPage) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(203, 213, 225); // slate-300
      doc.text(
        `${trip.title.toUpperCase()}  ·  ${trip.destination.toUpperCase()}`,
        margin + 6,
        y + 19
      );
      doc.text(
        `Generated: ${new Date().toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })}`,
        pageWidth - margin - 6,
        y + 19,
        { align: 'right' }
      );
      y += 34;
    } else {
      y += 18;
    }

    doc.setTextColor(15, 23, 42);
  };

  // First page header
  drawHeader(true);

  // Executive KPI summary box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');

  const colW = contentWidth / 4;

  // Box 1: Total Spent
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL GROUP SPENT', margin + 6, y + 7);
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(formatPdfCurrency(totalTripExpenditurePaise), margin + 6, y + 16);

  // Box 2: Total Settled
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL SETTLED', margin + colW + 6, y + 7);
  doc.setFontSize(12);
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text(formatPdfCurrency(totalSettledPaise), margin + colW + 6, y + 16);

  // Box 3: Participants
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('GROUP MEMBERS', margin + colW * 2 + 6, y + 7);
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`${participants.length} Members`, margin + colW * 2 + 6, y + 16);

  // Box 4: Total Expenses
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('EXPENSES LOGGED', margin + colW * 3 + 6, y + 7);
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`${expenses.length} Items`, margin + colW * 3 + 6, y + 16);

  y += 30;

  // ----------------------------------------------------
  // SECTION 1: AUTOMATIC SETTLEMENT TABLE
  // ----------------------------------------------------
  checkPageBreak(50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('1. Automatic Settlement Matrix (Who Owes Whom)', margin, y);
  y += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Mathematically minimized cash transfers to settle all shared debts in the fewest transactions.',
    margin,
    y
  );
  y += 5;

  // Settlement Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);

  doc.text('Paying Member (Debtor)', margin + 4, y + 5);
  doc.text('Receiving Member (Creditor)', margin + 65, y + 5);
  doc.text('Settlement Amount', margin + 125, y + 5);
  doc.text('Transfer Status', margin + 160, y + 5);
  y += 8;

  doc.setFont('helvetica', 'normal');
  if (suggested.length === 0) {
    doc.setFillColor(240, 253, 244);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setTextColor(22, 101, 52);
    doc.setFontSize(8.5);
    doc.text(
      'All group members are currently fully settled. No pending transfers required!',
      margin + 4,
      y + 5.5
    );
    y += 12;
  } else {
    suggested.forEach((s, idx) => {
      checkPageBreak(8);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 1, contentWidth, 7, 'F');
      }
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(s.fromName, margin + 4, y + 4);
      doc.text(s.toName, margin + 65, y + 4);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9); // amber-700
      doc.text(formatPdfCurrency(s.amountPaise), margin + 125, y + 4);

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.text('Recommended Transfer', margin + 160, y + 4);
      y += 7;
    });
    y += 4;
  }

  // Also show completed settlements if recorded
  const completedSettlements = settlements.filter((s) => s.isCompleted);
  if (completedSettlements.length > 0) {
    checkPageBreak(30);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('Recorded / Confirmed Settlements:', margin, y);
    y += 5;

    completedSettlements.forEach((cs) => {
      checkPageBreak(6);
      const fromName = pMap.get(cs.fromParticipantId) || 'Unknown';
      const toName = pMap.get(cs.toParticipantId) || 'Unknown';
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(
        `[CONFIRMED]  ${fromName} paid ${toName} : ${formatPdfCurrency(cs.amountPaise)}  ${
          cs.completedAt ? `(on ${new Date(cs.completedAt).toLocaleDateString()})` : ''
        }`,
        margin + 4,
        y + 3
      );
      y += 5.5;
    });
    y += 6;
  } else {
    y += 4;
  }

  // ----------------------------------------------------
  // SECTION 2: PARTICIPANT FINANCIAL LEDGER
  // ----------------------------------------------------
  checkPageBreak(50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('2. Participant Financial Balances', margin, y);
  y += 5;

  // Participant Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);

  doc.text('Member Name', margin + 4, y + 5);
  doc.text('Actually Paid', margin + 55, y + 5);
  doc.text('Assigned Share', margin + 95, y + 5);
  doc.text('Net Balance', margin + 135, y + 5);
  doc.text('Status', margin + 165, y + 5);
  y += 8;

  doc.setFont('helvetica', 'normal');
  financials.forEach((f, idx) => {
    checkPageBreak(7);
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 1, contentWidth, 7, 'F');
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(f.name, margin + 4, y + 4);

    doc.setFont('helvetica', 'normal');
    doc.text(formatPdfCurrency(f.paidPaise), margin + 55, y + 4);
    doc.text(formatPdfCurrency(f.sharePaise), margin + 95, y + 4);

    if (f.netBalancePaise > 50) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 163, 74); // Green
      doc.text(formatPdfCurrency(f.netBalancePaise, true), margin + 135, y + 4);
      doc.text('Gets back', margin + 165, y + 4);
    } else if (f.netBalancePaise < -50) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(220, 38, 38); // Red
      doc.text(formatPdfCurrency(f.netBalancePaise, true), margin + 135, y + 4);
      doc.text('Owes', margin + 165, y + 4);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('Rs. 0.00', margin + 135, y + 4);
      doc.text('Settled', margin + 165, y + 4);
    }

    doc.setTextColor(15, 23, 42);
    y += 7;
  });

  y += 8;

  // ----------------------------------------------------
  // SECTION 3: CATEGORY EXPENSE SUMMARY
  // ----------------------------------------------------
  checkPageBreak(40);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('3. Category Spending Breakdown', margin, y);
  y += 5;

  const categoryTotals = new Map<string, number>();
  expenses.forEach((e) => {
    categoryTotals.set(e.category, (categoryTotals.get(e.category) || 0) + e.amountPaise);
  });

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Category', margin + 4, y + 5);
  doc.text('Total Spent', margin + 95, y + 5);
  doc.text('% of Group Spend', margin + 145, y + 5);
  y += 8;

  Array.from(categoryTotals.entries()).forEach(([cat, paise], idx) => {
    checkPageBreak(7);
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 1, contentWidth, 7, 'F');
    }
    const catName = cat.charAt(0).toUpperCase() + cat.slice(1);
    const pct = totalTripExpenditurePaise > 0 ? (paise / totalTripExpenditurePaise) * 100 : 0;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(catName, margin + 4, y + 4);
    doc.text(formatPdfCurrency(paise), margin + 95, y + 4);
    doc.text(`${pct.toFixed(1)}%`, margin + 145, y + 4);
    y += 7;
  });

  y += 8;

  // ----------------------------------------------------
  // SECTION 4: ITEMIZED EXPENSE CHRONOLOGY
  // ----------------------------------------------------
  checkPageBreak(50);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`4. Itemized Expense Log (${expenses.length} Items)`, margin, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Date', margin + 4, y + 5);
  doc.text('Expense Title', margin + 30, y + 5);
  doc.text('Category', margin + 85, y + 5);
  doc.text('Paid By', margin + 115, y + 5);
  doc.text('Split', margin + 145, y + 5);
  doc.text('Amount', margin + 165, y + 5);
  y += 8;

  doc.setFont('helvetica', 'normal');
  expenses.forEach((e, idx) => {
    checkPageBreak(7);
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 1, contentWidth, 7, 'F');
    }

    const payer = pMap.get(e.paidByParticipantId) || 'Unknown';
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(new Date(e.date).toLocaleDateString(), margin + 4, y + 4);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(e.title.slice(0, 26), margin + 30, y + 4);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(e.category, margin + 85, y + 4);
    doc.text(payer.slice(0, 14), margin + 115, y + 4);
    doc.text(e.splitMethod, margin + 145, y + 4);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(formatPdfCurrency(e.amountPaise), margin + 165, y + 4);
    y += 7;
  });

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - margin - 4, pageWidth - margin, pageHeight - margin - 4);

    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text(
      `TripSplit Expense Management Platform  ·  ${trip.title}`,
      margin,
      pageHeight - margin
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - margin, {
      align: 'right',
    });
  }

  const cleanFilename = `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_expense_report.pdf`;
  doc.save(cleanFilename);
}
