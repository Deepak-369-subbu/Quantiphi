document.addEventListener('DOMContentLoaded', () => {
  // Select DOM Elements
  const totalIncomeVal = document.getElementById('totalIncomeVal');
  const totalExpensesVal = document.getElementById('totalExpensesVal');
  const netBalanceVal = document.getElementById('netBalanceVal');
  const expectedSavingsVal = document.getElementById('expectedSavingsVal');
  const expectedPointsVal = document.getElementById('expectedPointsVal');
  const incomeDailyAvgVal = document.getElementById('incomeDailyAvgVal');
  const expenseDailyAvgVal = document.getElementById('expenseDailyAvgVal');
  const burnRateTodayVal = document.getElementById('burnRateTodayVal');
  const burnRateDateLabel = document.getElementById('burnRateDateLabel');
  
  const netWorthVelocityBar = document.getElementById('netWorthVelocityBar');
  const netWorthVelocityText = document.getElementById('netWorthVelocityText');
  const commitmentsBlock = document.getElementById('commitmentsBlock');
  const commitmentsTotalVal = document.getElementById('commitmentsTotalVal');
  
  const splitsTrackerBar = document.getElementById('splitsTrackerBar');
  const splitsTrackerText = document.getElementById('splitsTrackerText');
  
  const trackFoodAmount = document.getElementById('track-food-amount');
  const trackFoodFill = document.getElementById('track-food-fill');
  const trackFoodPercentage = document.getElementById('track-food-percentage');
  
  const trackTravelAmount = document.getElementById('track-travel-amount');
  const trackTravelFill = document.getElementById('track-travel-fill');
  const trackTravelPercentage = document.getElementById('track-travel-percentage');
  
  const trackSalaryAmount = document.getElementById('track-salary-amount');
  const trackSalaryFill = document.getElementById('track-salary-fill');
  const trackSalaryPercentage = document.getElementById('track-salary-percentage');
  
  const trackMiscAmount = document.getElementById('track-misc-amount');
  const trackMiscFill = document.getElementById('track-misc-fill');
  const trackMiscPercentage = document.getElementById('track-misc-percentage');

  const trackVelocityAmount = document.getElementById('track-velocity-amount');
  const trackVelocityFill = document.getElementById('track-velocity-fill');
  const trackVelocityPercentage = document.getElementById('track-velocity-percentage');
 
  const parserForm = document.getElementById('parserForm');
  const rawTextInput = document.getElementById('rawTextInput');
  const transactionsFeed = document.getElementById('transactionsFeed');
  const timelineCount = document.getElementById('timelineCount');
  const resetBtn = document.getElementById('resetBtn');
  const presetChips = document.querySelectorAll('.preset-chip');
  const streamFilterSelect = document.getElementById('streamFilterSelect');

  // Budget Constants for visual progress tracks
  const BUDGETS = {
    "Food & Dining": 10000,
    "Travel & Commute": 8000,
    "Salary & Income": 50000,
    "Miscellaneous": 15000,
    "Today's Burn Rate": 5000
  };

  // State
  let transactionsState = [];
  let metricsState = {};
  let activeCategoryFilter = null;

  // Initialize
  fetchData();

  // Reset Demo Data
  resetBtn.addEventListener('click', async () => {
    try {
      resetBtn.disabled = true;
      resetBtn.innerHTML = `
        <svg class="spinner-mini" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 1s linear infinite;"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>
        Resetting...
      `;
      
      const response = await fetch('/api/transactions/reset', { method: 'POST' });
      const data = await response.json();
      
      transactionsState = data.transactions;
      metricsState = data.metrics;
      renderUI();
    } catch (err) {
      console.error("Error resetting data:", err);
    } finally {
      resetBtn.disabled = false;
      resetBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
        Reset Demo Data
      `;
    }
  });

  // Submit Inbound Transaction SMS Form
  parserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawText = rawTextInput.value.trim();
    if (!rawText) return;

    try {
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = true;
      submitBtn.innerHTML = 'Ingesting...';

      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText })
      });
      const data = await response.json();

      if (response.ok) {
        // Insert new transaction at top of state
        transactionsState.unshift(data.transaction);
        metricsState = data.metrics;
        
        rawTextInput.value = '';
        renderUI();
        
        // Scroll timeline to top to show the new card
        transactionsFeed.scrollTop = 0;
      } else {
        alert(data.error || "Failed to parse transaction");
      }
    } catch (err) {
      console.error("Error posting transaction:", err);
      alert("Error communicating with server.");
    } finally {
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
        Ingest Transaction
      `;
    }
  });

  // Setup presets click listeners
  presetChips.forEach(chip => {
    chip.addEventListener('click', () => {
      rawTextInput.value = chip.dataset.text;
      rawTextInput.focus();
    });
  });

  // Setup click listeners for category filtering
  const bindFilterClick = (id, categoryName) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', () => {
        if (activeCategoryFilter === categoryName) {
          activeCategoryFilter = null;
        } else {
          activeCategoryFilter = categoryName;
        }
        renderUI();
      });
    }
  };

  bindFilterClick('track-food', "Food & Dining");
  bindFilterClick('track-travel', "Travel & Commute");
  bindFilterClick('track-salary', "Salary & Income");
  bindFilterClick('track-misc', "Miscellaneous");

  if (splitsTrackerBar) {
    splitsTrackerBar.addEventListener('click', () => {
      if (activeCategoryFilter === "PENDING_SPLITS") {
        activeCategoryFilter = null;
      } else {
        activeCategoryFilter = "PENDING_SPLITS";
      }
      renderUI();
    });
  }

  // Stream header filter dropdown binding
  if (streamFilterSelect) {
    streamFilterSelect.addEventListener('change', (e) => {
      activeCategoryFilter = e.target.value === "ALL" ? null : e.target.value;
      renderUI();
    });
  }

  // Fetch Data from Server
  async function fetchData() {
    try {
      const response = await fetch('/api/transactions');
      const data = await response.json();
      transactionsState = data.transactions;
      metricsState = data.metrics;
      renderUI();
    } catch (err) {
      console.error("Error fetching data:", err);
      transactionsFeed.innerHTML = `
        <div class="empty-state">
          <p style="color: #ef4444;">Failed to connect to the backend server. Make sure Python is running.</p>
        </div>
      `;
    }
  }

  // Format Currencies
  function formatCurrency(amount) {
    return 'Rs. ' + amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // Format Dates
  function formatTimestamp(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    
    const options = { hour: '2-digit', minute: '2-digit', hour12: true };
    const timeStr = date.toLocaleTimeString('en-US', options);
    
    // Check if same day
    const isToday = date.toDateString() === now.toDateString();
    
    // Check if yesterday
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();
    
    if (isToday) {
      return `Today at ${timeStr}`;
    } else if (isYesterday) {
      return `Yesterday at ${timeStr}`;
    } else {
      const dateOptions = { day: 'numeric', month: 'short' };
      return `${date.toLocaleDateString('en-US', dateOptions)} at ${timeStr}`;
    }
  }

  // Category Icons Map
  const CATEGORY_ICONS = {
    "Food & Dining": "🍔",
    "Travel & Commute": "🚗",
    "Salary & Income": "💼",
    "Miscellaneous": "💳"
  };

  // Render metrics and list
  function renderUI() {
    // 1. Render Metrics Card values
    totalIncomeVal.textContent = formatCurrency(metricsState.totalIncome || 0);
    totalExpensesVal.textContent = formatCurrency(metricsState.totalExpenses || 0);
    netBalanceVal.textContent = formatCurrency(metricsState.netBalance || 0);
    expectedSavingsVal.textContent = formatCurrency(metricsState.totalExpectedSavings || 0);
    
    if (incomeDailyAvgVal) {
      incomeDailyAvgVal.textContent = `Daily Avg: ${formatCurrency(metricsState.dailyIncomeAvg || 0)}`;
    }
    if (expenseDailyAvgVal) {
      expenseDailyAvgVal.textContent = `Daily Avg: ${formatCurrency(metricsState.dailyExpenseAvg || 0)}`;
    }
    if (burnRateTodayVal) {
      burnRateTodayVal.textContent = formatCurrency(metricsState.burnRateToday || 0);
    }
    if (burnRateDateLabel && metricsState.todayDateStr) {
      burnRateDateLabel.textContent = `Today: ${metricsState.todayDateStr}`;
    }
    
    // Calculate simulated points (100 points per Rs. 5.00 cash savings, i.e., 20 points per Rupee of cash value, which matches Rs. 1 cashback = 40 reward points, or 2x points spent)
    // Let's sum points from all transaction records
    let totalPoints = 0;
    transactionsState.forEach(tx => {
      if (tx.expectedSavings) {
        totalPoints += tx.expectedSavings.points || 0;
      }
    });
    expectedPointsVal.textContent = `${totalPoints.toLocaleString()} Points projected`;

    // Style net balance color
    if (metricsState.netBalance < 0) {
      netBalanceVal.style.color = 'var(--color-outbound)';
    } else {
      netBalanceVal.style.color = 'var(--text-primary)';
    }

    // Update Net Worth Velocity Pulse Meter
    if (netWorthVelocityBar && netWorthVelocityText) {
      netWorthVelocityBar.className = 'velocity-pulse-bar';
      const bal = metricsState.netBalance || 0;
      if (bal >= 0) {
        netWorthVelocityBar.classList.add('wealth-building');
        netWorthVelocityText.textContent = `🟢 Accumulating Wealth (+${formatCurrency(bal)})`;
      } else {
        netWorthVelocityBar.classList.add('deficit-burning');
        netWorthVelocityText.textContent = `🟡 Deficit Burn Rate (${formatCurrency(bal)})`;
      }
    }

    // Update Recurring Commitments Summary Block
    if (commitmentsBlock && commitmentsTotalVal) {
      const recTotal = metricsState.recurringTotal || 0;
      commitmentsTotalVal.textContent = formatCurrency(recTotal);
      if (recTotal > 0) {
        commitmentsBlock.style.display = 'flex';
      } else {
        commitmentsBlock.style.display = 'none';
      }
    }

    // Update Pending Splits Tracker Bar
    if (splitsTrackerBar && splitsTrackerText) {
      const totalOwed = metricsState.pendingSplitsTotal || 0;
      const count = metricsState.pendingSplitsCount || 0;
      splitsTrackerText.textContent = `Owed: ${formatCurrency(totalOwed)} (${count} Pending)`;
      if (count > 0) {
        splitsTrackerBar.classList.add('has-pending');
      } else {
        splitsTrackerBar.classList.remove('has-pending');
      }
    }

    // 2. Render Progress blocks & toggle active filter classes
    updateProgressTrack("Food & Dining", trackFoodAmount, trackFoodFill, trackFoodPercentage);
    updateProgressTrack("Travel & Commute", trackTravelAmount, trackTravelFill, trackTravelPercentage);
    updateProgressTrack("Salary & Income", trackSalaryAmount, trackSalaryFill, trackSalaryPercentage);
    updateProgressTrack("Miscellaneous", trackMiscAmount, trackMiscFill, trackMiscPercentage);
    updateProgressTrack("Today's Burn Rate", trackVelocityAmount, trackVelocityFill, trackVelocityPercentage);

    const trackFoodEl = document.getElementById('track-food');
    const trackTravelEl = document.getElementById('track-travel');
    const trackSalaryEl = document.getElementById('track-salary');
    const trackMiscEl = document.getElementById('track-misc');
    
    if (trackFoodEl) trackFoodEl.classList.toggle('active-filter', activeCategoryFilter === 'Food & Dining');
    if (trackTravelEl) trackTravelEl.classList.toggle('active-filter', activeCategoryFilter === 'Travel & Commute');
    if (trackSalaryEl) trackSalaryEl.classList.toggle('active-filter', activeCategoryFilter === 'Salary & Income');
    if (trackMiscEl) trackMiscEl.classList.toggle('active-filter', activeCategoryFilter === 'Miscellaneous');

    // Sync stream dropdown value
    if (streamFilterSelect) {
      if (activeCategoryFilter === "PENDING_SPLITS") {
        streamFilterSelect.value = "ALL";
      } else {
        streamFilterSelect.value = activeCategoryFilter || "ALL";
      }
    }

    // 3. Render Transaction Stream (Filtered if activeFilter is set)
    let transactionsToRender = transactionsState;
    const totalSum = transactionsState.reduce((sum, tx) => sum + tx.amount, 0);
    if (activeCategoryFilter === "PENDING_SPLITS") {
      transactionsToRender = transactionsState.filter(tx => tx.splitInfo && tx.splitInfo.paymentStatus !== "Settled");
      const filteredSum = transactionsToRender.reduce((sum, tx) => {
        const split = tx.splitInfo;
        return sum + (split.amountPerPerson * (split.people - 1));
      }, 0);
      timelineCount.innerHTML = `Showing ${transactionsToRender.length} pending splits (Owed: ${formatCurrency(filteredSum)}) <span class="clear-filter-badge" id="clearFilterBtn">Clear Filter ✕</span>`;
    } else if (activeCategoryFilter) {
      transactionsToRender = transactionsState.filter(tx => {
        const cats = tx.categories || [tx.category || "Miscellaneous"];
        return cats.includes(activeCategoryFilter);
      });
      const filteredSum = transactionsToRender.reduce((sum, tx) => sum + tx.amount, 0);
      timelineCount.innerHTML = `Showing ${transactionsToRender.length} of ${transactionsState.length} transactions (Total: ${formatCurrency(filteredSum)}) <span class="clear-filter-badge" id="clearFilterBtn">Clear Filter ✕</span>`;
    } else {
      timelineCount.textContent = `${transactionsState.length} transaction${transactionsState.length === 1 ? '' : 's'} recorded (Total: ${formatCurrency(totalSum)})`;
    }
    
    if (transactionsToRender.length === 0) {
      transactionsFeed.innerHTML = `
        <div class="empty-state">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>
          <p>${activeCategoryFilter ? `No transactions found under "${activeCategoryFilter}".` : 'No transactions yet. Ingest an SMS alert above.'}</p>
        </div>
      `;
      
      const clearBtn = document.getElementById('clearFilterBtn');
      if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          activeCategoryFilter = null;
          renderUI();
        });
      }
      return;
    }

    transactionsFeed.innerHTML = '';

    transactionsToRender.forEach(tx => {
      const wrapper = document.createElement('div');
      wrapper.className = 'transaction-wrapper';
      
      const cats = tx.categories || [tx.category || "Miscellaneous"];
      const primaryCat = cats[0] || "Miscellaneous";
      const categoryClass = primaryCat.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const isOutbound = tx.type === 'outbound';
      const avatarIcon = CATEGORY_ICONS[primaryCat] || "💳";
      
      let savingsRowHTML = '';
      if (tx.expectedSavings) {
        const multText = tx.expectedSavings.multiplier ? ` | ${tx.expectedSavings.multiplier}` : '';
        savingsRowHTML = `
          <div class="savings-row">
            <div class="savings-info">
              <span class="savings-emoji">💎</span>
              <span class="savings-label">Expected Savings</span>
              <span>${formatCurrency(tx.expectedSavings.cashValue)} (+${tx.expectedSavings.points.toLocaleString()} PTS${multText})</span>
            </div>
            <div class="savings-partner">
              <span>via ${tx.expectedSavings.partner}</span>
            </div>
          </div>
        `;
      }

      let splitRowHTML = '';
      if (tx.splitInfo) {
        const pStatus = tx.splitInfo.paymentStatus || "Pending Settlement";
        const isSettled = pStatus === "Settled";
        const isSent = pStatus === "Request Sent";
        const statusClass = isSettled ? "settled" : (isSent ? "settled" : "pending");
        
        const settleBtnHTML = !isSettled ? `
          <button class="btn-settle-split" data-txid="${tx.id}" title="Mark as paid back">
            ✅ Settle
          </button>
        ` : '';
        
        const requestBtnHTML = !isSettled ? `
          <button class="upi-request-btn" data-url="${tx.splitInfo.upiIntentUrl || ''}">
            ⚡ Request via UPI
          </button>
        ` : '';
        
        splitRowHTML = `
          <div class="split-row" style="margin-top: 0.5rem; display: flex; justify-content: space-between; align-items: center; width: 100%;">
            <div class="savings-info">
              <span class="savings-emoji">👥</span>
              <span class="savings-label">Split Bill</span>
              <span>Split ${tx.splitInfo.people} ways: <strong>${formatCurrency(tx.splitInfo.amountPerPerson)}</strong> per person</span>
            </div>
            <div style="display: flex; gap: 0.5rem; align-items: center; flex-shrink: 0;">
              <span class="payment-status-badge ${statusClass}" id="pay-status-${tx.id}">${pStatus}</span>
              ${settleBtnHTML}
              ${requestBtnHTML}
            </div>
          </div>
        `;
      }

      const tagsHTML = cats.map(c => `
        <span class="tx-category-tag" data-category="${c}" title="Click to filter by ${c}">${c}</span>
      `).join('');

      let recurringBadgeHTML = '';
      if (tx.isRecurring) {
        recurringBadgeHTML = `
          <span class="recurring-badge">🔄 Recurring Subscription Tracked</span>
        `;
      }

      let impulseTagHTML = '';
      if (tx.isImpulse) {
        impulseTagHTML = `
          <span class="impulse-badge" title="Midnight cravings flagged">⚠️ Midnight Cravings Flagged</span>
        `;
      }

      let vpaIndicatorHTML = '';
      if (tx.vpaSignature && tx.vpaSignatureType) {
        const shortName = tx.vpaSignatureType === "Travel & Commute" ? "Travel" : tx.vpaSignatureType;
        vpaIndicatorHTML = `
          <span class="vpa-signature-badge" title="Auto-Tagged via VPA: ${tx.vpaSignature}">🏷️ Auto-Tagged via VPA Signature: [${shortName}]</span>
        `;
      }

      let peerIndicatorHTML = '';
      if (tx.transactionType === "Peer") {
        peerIndicatorHTML = `
          <div class="peer-indicator-row" style="margin-top: 0.25rem;">
            <span class="peer-badge">👥 Peer Transfer Detected</span>
          </div>
        `;
      }

      wrapper.innerHTML = `
        <div class="transaction-card ${categoryClass}" data-id="${tx.id}">
          <div class="tx-main-row">
            <div class="tx-details">
              <div class="tx-avatar" style="cursor: pointer;" title="Filter by ${primaryCat}">${avatarIcon}</div>
              <div class="tx-info">
                <span class="tx-description" title="${tx.description}">${tx.description}</span>
                ${peerIndicatorHTML}
                <span class="tx-time">
                  ${formatTimestamp(tx.timestamp)}
                  ${tagsHTML}
                  ${recurringBadgeHTML}
                  ${vpaIndicatorHTML}
                </span>
              </div>
            </div>
            <div class="tx-value-block">
              <span class="tx-value ${tx.type}">
                ${isOutbound ? '-' : '+'} ${formatCurrency(tx.amount)}
              </span>
            </div>
          </div>
          
          <div class="tx-control-row">
            <div style="display: flex; gap: 0.5rem; align-items: center;">
              <button class="raw-toggle-btn">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="toggle-icon"><polyline points="6 9 12 15 18 9"/></svg>
                <span>Show Raw SMS</span>
              </button>
              ${isOutbound ? `<button class="split-btn" data-txid="${tx.id}"><span class="emoji">👥</span> Split Bill</button>` : ''}
            </div>
            
            <div class="category-dropdown-wrapper" style="display: flex; align-items: center;">
              ${impulseTagHTML}
              <select class="category-select" data-txid="${tx.id}">
                <option value="Food & Dining" ${tx.category === 'Food & Dining' ? 'selected' : ''}>🍔 Food & Dining</option>
                <option value="Travel & Commute" ${tx.category === 'Travel & Commute' ? 'selected' : ''}>🚗 Travel & Commute</option>
                <option value="Salary & Income" ${tx.category === 'Salary & Income' ? 'selected' : ''}>💼 Salary & Income</option>
                <option value="Miscellaneous" ${tx.category === 'Miscellaneous' ? 'selected' : ''}>💳 Miscellaneous</option>
              </select>
            </div>
          </div>
          
          <div class="split-input-panel" id="split-panel-${tx.id}" style="display: none;">
            <input type="number" min="2" max="50" placeholder="Number of people (e.g. 3)" class="split-num-input" id="split-input-${tx.id}">
            <button class="btn-split-submit" data-txid="${tx.id}">Split</button>
          </div>

          <div class="raw-text-panel" style="display: none;">
            ${tx.rawText}
          </div>

          ${savingsRowHTML}
          ${splitRowHTML}
        </div>
      `;

      // Event listener for Raw SMS toggle
      const toggleBtn = wrapper.querySelector('.raw-toggle-btn');
      const rawPanel = wrapper.querySelector('.raw-text-panel');
      const toggleIcon = wrapper.querySelector('.toggle-icon');
      
      toggleBtn.addEventListener('click', () => {
        const isHidden = rawPanel.style.display === 'none';
        rawPanel.style.display = isHidden ? 'block' : 'none';
        toggleIcon.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
        toggleIcon.style.transition = 'transform 0.2s ease';
      });

      // Split bill triggers
      if (isOutbound) {
        const splitBtn = wrapper.querySelector('.split-btn');
        const splitPanel = wrapper.querySelector(`#split-panel-${tx.id}`);
        const splitInput = wrapper.querySelector(`#split-input-${tx.id}`);
        const splitSubmitBtn = wrapper.querySelector('.btn-split-submit');
        
        if (splitBtn) {
          splitBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isHidden = splitPanel.style.display === 'none';
            splitPanel.style.display = isHidden ? 'flex' : 'none';
            if (isHidden) splitInput.focus();
          });
        }
        
        if (splitSubmitBtn) {
          splitSubmitBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const people = parseInt(splitInput.value);
            if (isNaN(people) || people < 2) {
              alert("Please enter a valid number of people (2 or more)");
              return;
            }
            
            try {
              splitSubmitBtn.disabled = true;
              splitSubmitBtn.textContent = '...';
              
              const response = await fetch(`/api/transactions/${tx.id}/split`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ people })
              });
              const data = await response.json();
              if (response.ok) {
                // Update local state
                const txIdx = transactionsState.findIndex(t => t.id === tx.id);
                if (txIdx !== -1) {
                  transactionsState[txIdx].splitInfo = data.transaction.splitInfo;
                }
                metricsState = data.metrics;
                renderUI();
              } else {
                alert(data.error || "Failed to split bill");
              }
            } catch (err) {
              console.error("Error splitting bill:", err);
              alert("Error communicating with server.");
            } finally {
              splitSubmitBtn.disabled = false;
              splitSubmitBtn.textContent = 'Split';
            }
          });
        }
      }

      // Bind UPI request copy action
      const upiRequestBtn = wrapper.querySelector('.upi-request-btn');
      if (upiRequestBtn) {
        upiRequestBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const url = upiRequestBtn.dataset.url;
          if (url) {
            navigator.clipboard.writeText(url).then(() => {
              const originalHTML = upiRequestBtn.innerHTML;
              upiRequestBtn.innerHTML = `✅ Request Copied!`;
              upiRequestBtn.style.background = '#10b981';
              
              // Find status badge and update to Request Sent
              const statusBadge = wrapper.querySelector(`#pay-status-${tx.id}`);
              if (statusBadge) {
                statusBadge.textContent = "Request Sent";
                statusBadge.className = "payment-status-badge settled";
              }
              
              // Persist status change in memory
              tx.splitInfo.paymentStatus = "Request Sent";
              
              setTimeout(() => {
                upiRequestBtn.innerHTML = originalHTML;
                upiRequestBtn.style.background = '';
              }, 2000);
            }).catch(err => {
              console.error("Clipboard copy failed:", err);
              alert(`Link: ${url}`);
            });
          }
        });
      }

      // Bind split settle action
      const settleBtn = wrapper.querySelector('.btn-settle-split');
      if (settleBtn) {
        settleBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          try {
            settleBtn.disabled = true;
            settleBtn.textContent = '...';
            
            const response = await fetch(`/api/transactions/${tx.id}/split/status`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: "Settled" })
            });
            const data = await response.json();
            if (response.ok) {
              // Update local state
              const txIdx = transactionsState.findIndex(t => t.id === tx.id);
              if (txIdx !== -1) {
                transactionsState[txIdx].splitInfo = data.transaction.splitInfo;
              }
              metricsState = data.metrics;
              renderUI();
            } else {
              alert(data.error || "Failed to settle split");
            }
          } catch (err) {
            console.error("Error settling split:", err);
            alert("Error communicating with server.");
          }
        });
      }

      // Event listener for click to filter
      const avatarBtn = wrapper.querySelector('.tx-avatar');
      if (avatarBtn) {
        avatarBtn.addEventListener('click', () => {
          if (activeCategoryFilter === primaryCat) {
            activeCategoryFilter = null;
          } else {
            activeCategoryFilter = primaryCat;
          }
          renderUI();
        });
      }
      
      const categoryTagBtns = wrapper.querySelectorAll('.tx-category-tag');
      categoryTagBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cat = btn.dataset.category;
          if (activeCategoryFilter === cat) {
            activeCategoryFilter = null;
          } else {
            activeCategoryFilter = cat;
          }
          renderUI();
        });
      });

      // Event listener for category selection change
      const categorySelect = wrapper.querySelector('.category-select');
      categorySelect.addEventListener('change', async (e) => {
        const newCategory = e.target.value;
        const txId = e.target.dataset.txid;
        
        try {
          const response = await fetch(`/api/transactions/${txId}/category`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category: newCategory })
          });
          const data = await response.json();
          
          if (response.ok) {
            // Update local state category
            const txIndex = transactionsState.findIndex(t => t.id === txId);
            if (txIndex !== -1) {
              transactionsState[txIndex].category = newCategory;
            }
            metricsState = data.metrics;
            renderUI();
          } else {
            alert(data.error || "Failed to update category");
          }
        } catch (err) {
          console.error("Error updating category:", err);
          alert("Error communicating with server.");
        }
      });

      transactionsFeed.appendChild(wrapper);
    });

    // Bind event listener to Clear Filter badge if it was rendered in the timeline header
    const clearBtn = document.getElementById('clearFilterBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeCategoryFilter = null;
        renderUI();
      });
    }
  }

  // Update Progress Track fills and titles
  function updateProgressTrack(category, amountEl, fillEl, percentageEl) {
    const val = category === "Today's Burn Rate" ? (metricsState.burnRateToday || 0) : (metricsState.categoryTotals[category] || 0);
    const limit = BUDGETS[category];
    
    amountEl.textContent = formatCurrency(val);
    
    const percentage = Math.round((val / limit) * 100);
    fillEl.style.width = `${Math.min(percentage, 100)}%`;
    
    const dailyAvg = metricsState.categoryDailyAverages[category] || 0;
    const dailyAvgStr = category === "Today's Burn Rate" ? '' : ` | Daily Avg: ${formatCurrency(dailyAvg)}`;

    const trackIdMap = {
      "Food & Dining": "track-food",
      "Travel & Commute": "track-travel",
      "Salary & Income": "track-salary",
      "Miscellaneous": "track-misc",
      "Today's Burn Rate": "track-velocity"
    };
    
    const trackEl = document.getElementById(trackIdMap[category]);
    if (trackEl) {
      trackEl.classList.remove('status-warning', 'status-breached');
      const existingChip = trackEl.querySelector('.alert-chip');
      if (existingChip) existingChip.remove();
    }

    const isBreached = metricsState.categoryBreachedStatus && metricsState.categoryBreachedStatus[category];

    if (category === "Salary & Income") {
      percentageEl.textContent = `${percentage}% of target${dailyAvgStr}`;
      // Change salary fill color to a lighter green if hit target
      if (percentage >= 100) {
        fillEl.style.background = 'linear-gradient(135deg, #10b981, #34d399)';
      }
    } else {
      percentageEl.textContent = `${percentage}% of ${category === "Today's Burn Rate" ? "daily threshold" : "budget"}${dailyAvgStr}`;
      
      if (isBreached) {
        const isFullBreach = percentage >= 100;
        fillEl.style.background = isFullBreach ? 'linear-gradient(135deg, #ef4444, #b91c1c)' : 'linear-gradient(135deg, #f59e0b, #d97706)';
        if (trackEl) {
          trackEl.classList.add(isFullBreach ? 'status-breached' : 'status-warning');
          const chip = document.createElement('span');
          chip.className = `alert-chip ${isFullBreach ? 'breached' : 'warning'}`;
          chip.textContent = isFullBreach ? '⚠️ Limit Exceeded' : '⚠️ Track Near Capacity';
          trackEl.querySelector('.track-header').appendChild(chip);
        }
      } else {
        // Restore category gradient
        if (category === "Food & Dining") fillEl.style.background = 'var(--grad-food)';
        if (category === "Travel & Commute") fillEl.style.background = 'var(--grad-travel)';
        if (category === "Miscellaneous") fillEl.style.background = 'var(--grad-misc)';
        if (category === "Today's Burn Rate") fillEl.style.background = 'linear-gradient(135deg, #d946ef, #8b5cf6)';
      }
    }
  }
});
