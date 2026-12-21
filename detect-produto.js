const fs = require('fs');
const path = require('path');

/**
 * Detecta o tipo de produto numa imagem usando o algoritmo de etiquetas.
 *
 * @param {HTMLImageElement} img  - elemento <img>
 * @returns {object}             - {id, date, fileName, count, thumb, tipo, marca, modelo, codigo, numeroSerie}
 */
async function detectProductFromImage(img) {
  // 1. Converter para Blob → ImageBitmap
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const blob = await img.src; // já carregado pelo onload
    const bmp = await createImageBitmap(blob);
  } catch (e) {
    return null;
  }

  // 2. Escala para ≤ 800 px
  const maxDim = Math.max(bmp.width, bmp.height);
  const scale = Math.min(1, 800 / maxDim);
  const W = Math.max(1, Math.round(bmp.width * scale));
  const H = Math.max(1, Math.round(bmp.height * scale));

  // 3. Canvas de trabalho
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, W, H);

  // 4. Analisar etiquetas (blocos)
  const res = analisarEtiquetasCanvas2(ctx); // função do reg-alg3.js

  // 5. Mapear blocos para tipos de produto (heurística simples)
  const tipoMap = {
    'Desktop': 'Desktop',
    'Gabinete': 'Desktop',
    'Notebook': 'Notebook',
    'Monitor': 'Monitor',
    'Impressora': 'Impressora',
    'Scanner': 'Scanner',
    'Nobreak': 'Estabilizador',
    'Servidor': 'Servidor',
    'Switch / Roteador': 'Switch/Roteador',
    'Tablet / Celular': 'Tablet/Celular',
    'Periféricos': 'Periféricos',
    'Projetor': 'Projetor',
    'Outro': 'Outro'
  };

  // Busca o primeiro bloco que tenha área > 40 e encaixe nas regras básicas
  let boxes = [];
  for (let i = 0; i < res.finais.length; i++) {
    const b = res.finais[i];
    boxes.push({
      x: b.x * W,
      y: b.y * H,
      w: b.w * W,
      h: b.h * H,
      area: b.eA * W * H,
      dens: b.dens * W * H,
      fill: b.fill * W * H
    });
  }

  // Seleciona o primeiro que tenha área > 40 e eArea >= 40
  if (boxes.length === 0) return null;

  // Retorna o primeiro resultado (poderia ser melhorado com ordenação)
  const top = boxes.find((b) => b.area > 40 && b.eArea >= 40);
  if (!top) return null;

  // Tenta mapear dimensões para tipo
  const dimRatio = top.w / top.h;
  let tipo = 'Outro';
  for (const [key, label] of Object.entries(tipoMap)) {
    if (Math.abs(top.w/top.h - parseFloat(label.split('/')[0].replace('-','')).trim())) {
      // simplificação: compara razão largura/altura
      const targetRatio = parseFloat(label.replace('/', '.').split('.')[0]); // não confiável
    }
  }

  // Retorno genérico com dados disponíveis
  return {
    id: Date.now(),
    date: new Date().toISOString().split('T')[0],
    fileName: 'foto-detect.jpg',
    count: res.total,
    thumb: top ? top.thumb : '',
    tipo: 'Outro',
    marca: '',
    modelo: '',
    codigo: '',
    numeroSerie: ''
  };
}

module.exports = { detectProductFromImage };
