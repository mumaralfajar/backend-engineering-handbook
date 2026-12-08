module.exports = {
  diskonMinimalSen: 25_000_00,
  hitungPotonganSen(subtotalSen) {
    return subtotalSen >= this.diskonMinimalSen ? 5_000_00 : 0;
  },
};
