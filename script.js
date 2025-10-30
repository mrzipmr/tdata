// =========================================================
// FIREBASE CONFIGURATION (Ваша конфигурация)
// =========================================================
const firebaseConfig = {
    apiKey: "AIzaSyA6Ftt9tYcuuq0YfYzVMGyXKLhtUWyF5Fk",
    authDomain: "tdata-tdata.firebaseapp.com",
    projectId: "tdata-tdata",
    storageBucket: "tdata-tdata.firebasestorage.app",
    messagingSenderId: "804127804855",
    appId: "1:804127804855:web:9c5de068a81c2db2a8ac32",
    measurementId: "G-G9JM65H62"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

const FIRESTORE_COLLECTION = "products_inventory"; 
let ALL_DATA = []; 

// Состояния фильтров
let activeQuantityFilter = 'all'; // 'all' для сброса
let activeThirdNumFilter = null; 
let activeFirstNumFilter = null; 
let activeAspectFilter = null; 
let showAlternatives = false; // Состояние для показа альтернатив

// Диапазоны для рендеринга рядов
let MIN_THIRD_NUM = 0;
let MAX_THIRD_NUM = 0;
let MIN_FIRST_NUM = 0;
let MAX_FIRST_NUM = 0;
let MIN_ASPECT_NUM = 0;
let MAX_ASPECT_NUM = 0;


// --- FIELD MAP (Марка/Модель объединены, Сезон скрыт) ---
const FIELD_MAP = [
    { key: 'size',      header: 'Размер' },
    { key: 'brand_model_combined', header: 'Марка / Модель' }, 
    { key: 'quantity_price_combined', header: 'Кол-во / Цена' },
];

const statusDiv = document.getElementById('status');
const dataContainer = document.getElementById('dataTableContainer');
const loadDataBtn = document.getElementById('loadDataBtn');
const seasonToggle = document.getElementById('seasonToggle');
const filtersStage = document.getElementById('filtersStage');
const alternativesContainer = document.getElementById('alternativesContainer');


// =========================================================
// I. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// =========================================================

function updateStatus(message, isError = false) {
    statusDiv.textContent = message;
    statusDiv.className = isError ? 'error' : 'info';
}

function parseSize(sizeString) {
    if (!sizeString || typeof sizeString !== 'string') {
        return [0, 0, 0];
    }
    const parts = sizeString.split('/').map(p => parseInt(p.trim(), 10));
    return [
        parts[0] || 0, // [0] Первое (Ширина W)
        parts[1] || 0, // [1] Центральное (Профиль P)
        parts[2] || 0  // [2] Третье (Диаметр R)
    ];
}

function customSizeSorter(a, b) { 
    const sizeA = parseSize(a.size);
    const sizeB = parseSize(b.size);

    if (sizeA[2] !== sizeB[2]) { return sizeA[2] - sizeB[2]; }
    if (sizeA[0] !== sizeB[0]) { return sizeA[0] - sizeB[0]; }
    return sizeA[1] - sizeB[1];
}

function getQuantity(item) {
    const q = item.quantity;
    return typeof q === 'number' ? q : parseInt(q, 10) || 0;
}

function calculateTotalDiameter(width, aspect, rim) {
    const profileHeight = width * (aspect / 100);
    const rimDiameter = rim * 25.4;
    return rimDiameter + (2 * profileHeight);
}

// --- Инициализация диапазонов ---
function initializeThirdNumRange(data) {
    const thirdSizes = data.map(item => parseSize(item.size)[2]).filter(size => size > 0);
    MIN_THIRD_NUM = thirdSizes.length ? Math.min(...thirdSizes) : 0;
    MAX_THIRD_NUM = thirdSizes.length ? Math.max(...thirdSizes) : 0;
}

function initializeFirstNumRange(data) {
    const firstSizes = data.map(item => parseSize(item.size)[0]).filter(size => size > 0);
    MIN_FIRST_NUM = firstSizes.length ? Math.min(...firstSizes) : 0;
    MAX_FIRST_NUM = firstSizes.length ? Math.max(...firstSizes) : 0;
}

function initializeAspectRange(data) {
    const aspectSizes = data.map(item => parseSize(item.size)[1]).filter(size => size > 0);
    MIN_ASPECT_NUM = aspectSizes.length ? Math.min(...aspectSizes) : 0;
    MAX_ASPECT_NUM = aspectSizes.length ? Math.max(...aspectSizes) : 0;
    MIN_ASPECT_NUM = Math.floor(MIN_ASPECT_NUM / 5) * 5; 
    MAX_ASPECT_NUM = Math.ceil(MAX_ASPECT_NUM / 5) * 5; 
}


// =========================================================
// II. ФУНКЦИИ РЕНДЕРИНГА
// =========================================================

function renderTable(data, alternativeData = []) {
    dataContainer.innerHTML = ''; 
    const fullData = [...data, ...alternativeData];
    
    if (fullData.length === 0) {
        dataContainer.innerHTML = '<p>Нет данных для отображения, соответствующих фильтрам.</p>';
        return;
    }
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = table.createTHead();
    const headerRow = thead.insertRow();
    
    FIELD_MAP.forEach(field => {
        let th = document.createElement('th');
        th.textContent = field.header; 
        headerRow.appendChild(th);
    });

    const tbody = table.createTBody();
    
    // --- Вспомогательная функция для рендеринга одной строки ---
    const renderRow = (item, isAlternative = false) => {
        const row = tbody.insertRow();
        const currentSeason = (item.season || '').toString().trim().toLowerCase();
        
        if (isAlternative) { row.classList.add('alternative-row'); }

        FIELD_MAP.forEach(field => {
            const cell = row.insertCell();
            
            if (field.key === 'size') {
                let text = (item.size || '');
                
                // Разница в диаметре выводится только в заголовке группы

                let styleClasses = [];
                if (item.n_field) { styleClasses.push('size-n-data'); }
                if (item.c_field) { styleClasses.push('size-c-data'); }
                cell.innerHTML = `<span class="${styleClasses.join(' ')}">${text}</span>`;
            } 
            else if (field.key === 'brand_model_combined') {
                const brand = item.brand || '';
                const model = item.model || '';
                let modelClass = 'model-data';
                if (currentSeason === 'зима') { modelClass += ' model-winter'; } 
                else if (currentSeason === 'лето') { modelClass += ' model-summer'; }
                cell.innerHTML = `<div>${brand}</div><div class="${modelClass}">${model}</div>`;
            } 
            else if (field.key === 'quantity_price_combined') {
                const quantity = item.quantity !== null ? item.quantity : '';
                const price = item.calculatedPrice !== null ? item.calculatedPrice.toFixed(2) : ''; 
                cell.innerHTML = `<div>${quantity}</div><div class="price-data">${price}</div>`;
            } 
            else { cell.textContent = item[field.key] || ''; }
        });
    };
    
    // 1. РЕНДЕРИНГ ОСНОВНЫХ РЕЗУЛЬТАТОВ
    data.forEach(item => renderRow(item, false));

    // 2. РЕНДЕРИНГ АЛЬТЕРНАТИВ
    if (alternativeData.length > 0) {
        
        const groups = alternativeData.reduce((acc, item) => {
            const key = item.originalSize || 'Нет соответствия';
            if (!acc[key]) acc[key] = [];
            acc[key].push(item);
            return acc;
        }, {});
        
        for (const originalSizeKey in groups) {
            
            // Вычисление данных для заголовка (УНИКАЛИЗАЦИЯ И ФОРМАТИРОВАНИЕ)
            const uniqueAltStrings = new Set();
            groups[originalSizeKey].forEach(item => {
                const diff = item.diameterDifference || '';
                uniqueAltStrings.add(`${item.size} [${diff}]`);
            });
            
            const altDetails = Array.from(uniqueAltStrings).join(', ');
            const originalSize = groups[originalSizeKey][0].originalSize;
            
            // Разделитель группы
            const separatorRow = tbody.insertRow();
            separatorRow.className = 'group-separator';
            const separatorCell = separatorRow.insertCell();
            separatorCell.colSpan = FIELD_MAP.length;
            separatorCell.textContent = `Альтернативы для: ${originalSize} (Альт: ${altDetails})`;

            groups[originalSizeKey].forEach(item => {
                renderRow(item, true); // Рендерим с флагом альтернативы
            });
        }
    }
    
    dataContainer.appendChild(table);
}


function renderQuantityStage(currentData) {
    const group = document.createElement('div');
    group.className = 'filter-group';
    
    const quantityOptions = [
        {val: 'all', text: 'Все'}, 
        {val: '1+', text: '1+'}, 
        {val: '2+', text: '2+'}, 
        {val: '4+', text: '4+'}
    ];

    if (activeQuantityFilter !== 'all') {
        const activeText = quantityOptions.find(o => o.val === activeQuantityFilter).text;
        const label = document.createElement('div');
        label.className = 'active-item-label';
        label.textContent = activeText;
        label.dataset.quantityValue = activeQuantityFilter;
        group.appendChild(label);
        
        const allButton = quantityOptions.find(o => o.val === 'all');
        const item = document.createElement('div');
        item.classList.add('range-item', 'available');
        item.textContent = allButton.text;
        item.dataset.quantityValue = allButton.val;
        group.appendChild(item);

    } else {
        quantityOptions.forEach(opt => {
            const item = document.createElement('div');
            item.classList.add('range-item', 'available');
            if (opt.val === 'all') { item.classList.add('active-filter'); }
            item.textContent = opt.text;
            item.dataset.quantityValue = opt.val;
            group.appendChild(item);
        });
    }

    filtersStage.appendChild(group);
}


function renderSizeStage(currentData, type, activeFilterState, minVal, maxVal, step, sizeIndex, clickHandler) {
    const group = document.createElement('div');
    group.className = 'filter-group';

    if (activeFilterState !== null) {
        const label = document.createElement('div');
        label.className = 'active-item-label';
        label.textContent = activeFilterState;
        label.dataset.value = activeFilterState;
        label.dataset.type = type;
        group.appendChild(label);
    }
    
    if (activeFilterState === null) {
        
        if (sizeIndex === 0) {
            const presentFirstNums = Array.from(new Set(currentData.map(item => parseSize(item.size)[0])))
                .filter(n => n >= minVal && n <= maxVal)
                .sort((a, b) => a - b);
            
            let nextValueToRender = minVal;

            while (true) {
                const actualValue = presentFirstNums.find(num => num >= nextValueToRender);

                if (!actualValue || actualValue > maxVal) break;

                const item = document.createElement('div');
                item.classList.add('range-item', 'available');
                item.textContent = actualValue;
                item.dataset.value = actualValue;
                item.dataset.type = type;
                group.appendChild(item);

                nextValueToRender = actualValue + step;
            }
        
        } else {
             const presentSizes = new Set(currentData.map(item => parseSize(item.size)[sizeIndex]));

             for (let i = minVal; i <= maxVal; i += step) {
                 if (i === 0 && step !== 1) continue;
                 if (!presentSizes.has(i)) continue;

                 const item = document.createElement('div');
                 item.classList.add('range-item', 'available');
                 item.textContent = i;
                 item.dataset.value = i;
                 item.dataset.type = type;
                 group.appendChild(item);
             }
        }
    }
    
    if (group.children.length > 0) {
        filtersStage.appendChild(group);
    }
}


function renderDynamicFilters(currentData) {
    filtersStage.innerHTML = '';
    
    renderAlternativesButton();

    renderQuantityStage(currentData);

    if (activeQuantityFilter !== 'all' && !showAlternatives) {
        renderSizeStage(currentData, 
                        'third', 
                        activeThirdNumFilter, 
                        MIN_THIRD_NUM, MAX_THIRD_NUM, 1, 2, 
                        handleThirdNumClick);

        if (activeThirdNumFilter !== null) {
            renderSizeStage(currentData, 
                            'first', 
                            activeFirstNumFilter, 
                            MIN_FIRST_NUM, MAX_FIRST_NUM, 10, 0, 
                            handleFirstNumClick);
            
            if (activeFirstNumFilter !== null) {
                renderSizeStage(currentData, 
                                'aspect', 
                                activeAspectFilter, 
                                MIN_ASPECT_NUM, MAX_ASPECT_NUM, 5, 1, 
                                handleAspectFilterClick);
            }
        }
    }
}


/** Рендерит кнопку "Альтернативы" и привязывает событие. */
function renderAlternativesButton() {
    alternativesContainer.innerHTML = '';
    
    const isReady = (activeQuantityFilter !== 'all' && activeThirdNumFilter !== null && activeFirstNumFilter !== null && activeAspectFilter !== null);
    
    if (isReady) {
        const btn = document.createElement('button');
        btn.className = 'alternative-button';
        btn.textContent = showAlternatives ? 'Показать текущий фильтр' : 'Показать альтернативы (+/-2%)';
        if (showAlternatives) { btn.classList.add('active'); }
        
        btn.addEventListener('click', () => {
            showAlternatives = !showAlternatives;
            applyFilterAndRender();
        });
        alternativesContainer.appendChild(btn);
    }
}


// =========================================================
// IV. ОБРАБОТЧИКИ КЛИКОВ И ГЛАВНАЯ ЛОГИКА
// =========================================================

function handleQuantityClick(event) {
    const clickedValue = event.target.dataset.quantityValue;
    
    if (clickedValue) {
        if (activeQuantityFilter === clickedValue) {
            activeQuantityFilter = 'all'; 
        } else {
            activeQuantityFilter = clickedValue;
        }
        
        activeThirdNumFilter = null;
        activeFirstNumFilter = null;
        activeAspectFilter = null;
        showAlternatives = false;

        applyFilterAndRender();
    }
}

function handleThirdNumClick(event) {
    if (!event.target.dataset.value) return; 
    const clickedValue = parseInt(event.target.dataset.value, 10);
    
    activeThirdNumFilter = (activeThirdNumFilter === clickedValue) ? null : clickedValue;
    
    activeFirstNumFilter = null; 
    activeAspectFilter = null;
    showAlternatives = false;
    
    applyFilterAndRender();
}

function handleFirstNumClick(event) {
    if (activeThirdNumFilter === null) return; 
    const clickedValue = parseInt(event.target.dataset.value, 10);
    
    activeFirstNumFilter = (activeFirstNumFilter === clickedValue) ? null : clickedValue;
    
    activeAspectFilter = null;
    showAlternatives = false;

    applyFilterAndRender();
}

function handleAspectFilterClick(event) {
    if (activeFirstNumFilter === null) return; 
    const clickedValue = parseInt(event.target.dataset.value, 10);
    activeAspectFilter = (activeAspectFilter === clickedValue) ? null : clickedValue;
    
    showAlternatives = false;
    applyFilterAndRender();
}

async function fetchAllDataFromFirestore() {
    updateStatus("Запрос данных из базы...");
    loadDataBtn.disabled = true;
    ALL_DATA = []; 

    try {
        const snapshot = await db.collection(FIRESTORE_COLLECTION).get();
        snapshot.forEach(doc => { ALL_DATA.push(doc.data()); });

        if (ALL_DATA.length > 0) {
            initializeThirdNumRange(ALL_DATA);
            initializeFirstNumRange(ALL_DATA);
            initializeAspectRange(ALL_DATA);
            updateStatus(`Успешно загружено ${ALL_DATA.length} записей.`);
        } else {
            updateStatus(`Коллекция "${FIRESTORE_COLLECTION}" пуста.`, false);
        }
    } catch (error) {
        console.error("Ошибка при получении данных:", error);
        updateStatus(`Ошибка: Не удалось загрузить данные из Firestore.`, true);
    } finally {
        loadDataBtn.disabled = false;
    }
}

function applyFilterAndRender() {
    let filterMultiplier = 1; 
    let filterOffset = 0;

    // 1. БАЗОВАЯ ФИЛЬТРАЦИЯ ПО СЕЗОННОСТИ (Применяем к ALL_DATA)
    const targetSeason = seasonToggle.checked ? 'Лето' : 'Зима'; 
    let seasonalData = ALL_DATA.filter(item => (item.season || '').toString().trim().toLowerCase() === targetSeason.toLowerCase());
    
    const isQuantityFilterActive = activeQuantityFilter !== 'all';

    // 2. ФИЛЬТРАЦИЯ ПО КОЛИЧЕСТВУ
    let standardResults = [...seasonalData]; 
    
    if (isQuantityFilterActive) {
        switch (activeQuantityFilter) {
            case '1+': 
                filterOffset = 100;
                standardResults = standardResults.filter(item => { const q = getQuantity(item); return q >= 1 && q !== 2 && q !== 4; }); 
                break;
            case '2+': 
                filterMultiplier = 2; filterOffset = 300;
                standardResults = standardResults.filter(item => { const q = getQuantity(item); return q >= 2 && q !== 4; }); 
                break;
            case '4+': 
                filterMultiplier = 4; filterOffset = 500;
                standardResults = standardResults.filter(item => getQuantity(item) >= 4);
                break;
        }
    }

    // 3. ПРИМЕНЕНИЕ КАСКАДНОЙ ФИЛЬТРАЦИИ К СТАНДАРТНЫМ РЕЗУЛЬТАТАМ
    if (activeThirdNumFilter !== null) {
        standardResults = standardResults.filter(item => parseSize(item.size)[2] === activeThirdNumFilter);
    }
    if (activeFirstNumFilter !== null) {
        standardResults = standardResults.filter(item => parseSize(item.size)[0] === activeFirstNumFilter);
    }
    if (activeAspectFilter !== null) {
        standardResults = standardResults.filter(item => parseSize(item.size)[1] === activeAspectFilter);
    }
    
    // 4. ПОИСК АЛЬТЕРНАТИВ
    let alternativeResults = [];
    const isSizeFilterComplete = (activeThirdNumFilter !== null && activeFirstNumFilter !== null && activeAspectFilter !== null);
    
    if (showAlternatives && isQuantityFilterActive && isSizeFilterComplete) {
        
        const targetThird = activeThirdNumFilter;
        const targetFirst = activeFirstNumFilter;
        const targetAspect = activeAspectFilter;
        const targetSizeString = `${targetFirst}/${targetAspect}/${targetThird}`;

        const idealDiameter = calculateTotalDiameter(targetFirst, targetAspect, targetThird);
        const tolerance = idealDiameter * 0.02;
        const lowerBound = idealDiameter - tolerance;
        const upperBound = idealDiameter + tolerance;
        
        // Получаем все записи, которые прошли фильтр количества И СЕЗОННОСТИ
        let potentialAlternatives = [...seasonalData];

        if (activeQuantityFilter === '1+') { potentialAlternatives = potentialAlternatives.filter(item => { const q = getQuantity(item); return q >= 1 && q !== 2 && q !== 4; }); }
        else if (activeQuantityFilter === '2+') { potentialAlternatives = potentialAlternatives.filter(item => { const q = getQuantity(item); return q >= 2 && q !== 4; }); }
        else if (activeQuantityFilter === '4+') { potentialAlternatives = potentialAlternatives.filter(item => getQuantity(item) >= 4); }

        
        alternativeResults = potentialAlternatives.filter(item => {
            const sizeParts = parseSize(item.size);
            const itemWidth = sizeParts[0];
            const itemAspect = sizeParts[1];
            const itemRim = sizeParts[2];
            
            if (itemRim !== targetThird) return false;
            if (item.size === targetSizeString) return false; // ИСКЛЮЧЕНИЕ ТОЧНОГО СОВПАДЕНИЯ
            
            if (Math.abs(itemWidth - targetFirst) > 10) return false; // Фильтр ширины
            
            const itemDiameter = calculateTotalDiameter(itemWidth, itemAspect, itemRim);
            const isDiameterMatch = itemDiameter >= lowerBound && itemDiameter <= upperBound;
            
            if (isDiameterMatch) {
                // Расчет и форматирование разницы в мм (до одной десятой, без .0)
                const diffRaw = itemDiameter - idealDiameter;
                const diameterDiff = (Math.round(diffRaw * 10) / 10);
                const diffString = diameterDiff % 1 === 0 ? String(diameterDiff) : diameterDiff.toFixed(1);
                const sign = diameterDiff > 0 ? '+' : '';

                item.originalSize = targetSizeString;
                item.isAlternativeRow = true;
                item.diameterDifference = sign + diffString; // Сохраняем отформатированную строку
            }
            return isDiameterMatch;
        });
    }

    // 5. РАСЧЕТ ЦЕНЫ
    const calculatePrice = (dataArr) => {
        return dataArr.map(item => {
            const originalPrice = parseFloat(item.price) || 0;
            let calculatedPrice = originalPrice * filterMultiplier + filterOffset;
            return { ...item, calculatedPrice: calculatedPrice };
        });
    };

    standardResults = calculatePrice(standardResults);
    alternativeResults = calculatePrice(alternativeResults);

    // 6. СОРТИРОВКА
    standardResults.sort(customSizeSorter);
    alternativeResults.sort(customSizeSorter);

    // 7. Обновление UI
    renderDynamicFilters(standardResults); 
    
    if (ALL_DATA.length > 0) {
        const currentQText = activeQuantityFilter === 'none' ? 'Все' : activeQuantityFilter;
        const totalShown = standardResults.length + alternativeResults.length;
        updateStatus(`Отображается ${totalShown} записей. Фильтр Q: ${currentQText}. (${targetSeason}).`);
    }

    // 8. РЕНДЕРИНГ ТАБЛИЦЫ
    renderTable(standardResults, alternativeResults);
}

async function fetchAndFilterData() {
    if (ALL_DATA.length === 0) {
        await fetchAllDataFromFirestore();
    }
    applyFilterAndRender();
}


// =========================================================
// V. ПРИВЯЗКА СОБЫТИЙ
// =========================================================

document.addEventListener('DOMContentLoaded', fetchAndFilterData);
loadDataBtn.addEventListener('click', fetchAndFilterData);
seasonToggle.addEventListener('change', applyFilterAndRender);

filtersStage.addEventListener('click', (e) => {
    if (e.target.closest('.active-item-label, .range-item')) {
        const target = e.target.closest('.active-item-label, .range-item');

        if (target.dataset.quantityValue) {
            handleQuantityClick(e);
        } else if (target.dataset.type === 'third') {
            handleThirdNumClick(e);
        } else if (target.dataset.type === 'first') {
            handleFirstNumClick(e);
        } else if (target.dataset.type === 'aspect') {
            handleAspectFilterClick(e);
        }
    }
});