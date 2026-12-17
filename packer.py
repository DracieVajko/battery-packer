import getopt
import sys

MAX_INT = 18446744073709551616

def pack_cells(series_count, capacities, max_pack_differential, max_difference_between_packs, capacity_target, verbose):
    if series_count <= 0:
        raise ValueError("series_count must be positive")
    capacity_target = int(capacity_target)
    while capacity_target > 0:
        packs = []
        discarded_cells = []
        start = 0
        while start < len(capacities):
            capacity, pack_start, pack_end = find_pack_with_capacity(capacities, start, len(capacities), max_pack_differential, capacity_target)
            if pack_end <= pack_start:
                break
            if start > 0 and pack_start > start:
                discarded_cells.extend(capacities[start:pack_start])
            packs.append(capacities[pack_start:pack_end])
            start = pack_end
        if validate(packs, max_pack_differential, max_difference_between_packs, series_count):
            used = packs[:series_count]
            for pack in packs[series_count:]:
                discarded_cells.extend(pack)
            pack_caps = sorted((compute_pack_capacity(p) for p in used), reverse=True)
            delta = pack_caps[0] - pack_caps[-1]
            percentage = round((delta / pack_caps[0]) * 100, 3)
            amp_hours = compute_amp_hours(used)
            watt_hours = round(3.6 * series_count * amp_hours, 0)
            print(f"Pack is valid. Created {series_count}S {amp_hours} Ah ({watt_hours} Wh) battery pack.")
            if verbose:
                print(f"Maximum capacity delta between packs is {delta} ({percentage}%)")
                print(f"Total Cells: {sum(len(p) for p in used)} / {len(capacities)}")
                print(f"Discarded Cells: {len(discarded_cells)} -> {discarded_cells}")
            return
        capacity_target -= 100
    print("No valid pack configuration found.")

def compute_amp_hours(packs):
    if not packs:
        return 0
    return round(min(compute_pack_capacity(p) for p in packs) / 1000, 2)

def compute_pack_capacity(pack):
    cell_count = len(pack)
    pack_smallest_cell = min(pack)
    return cell_count * pack_smallest_cell

def find_pack_with_capacity(capacities, start, end, max_pack_differential, target):
    if start >= end:
        return 0, end, end
    start_index = start
    capacity = 0
    best_capacity, best_start, best_end = 0, start, start
    # Sliding window; since the cells are sorted by capacity, the largest possible packs,
    # while restricting capacity differential between the cells, are cells that are beside each other.
    for cell_index in range(start, end):
        capacity += capacities[cell_index]
        while capacities[start_index] - capacities[cell_index] > max_pack_differential:
            capacity -= capacities[start_index]
            start_index += 1
        if capacity > target:
            if best_end > best_start:
                # Return the best window that fits the target.
                return best_capacity, best_start, best_end
            # Even one cell exceeds the target: keep it rather than returning an empty pack.
            return capacity, start_index, cell_index + 1
        if capacity > best_capacity:
            best_capacity, best_start, best_end = capacity, start_index, cell_index + 1
    return best_capacity, best_start, best_end

def validate(packs, max_pack_differential, max_difference_between_packs, series_count):
    if len(packs) < series_count:
        return False
    min_cap = MAX_INT
    max_cap = 0
    success_message = ""
    for key, pack in enumerate(packs[:series_count]):
        pack = sorted(pack)
        pack_delta = pack[-1] - pack[0]
        percentage = round((pack_delta / pack[-1]) * 100, 3)
        m_amp_hours = compute_pack_capacity(pack)
        success_message = success_message + f"Pack {key} (Capacity: {m_amp_hours} mAh: Delta: {pack_delta} mAh ({percentage}%)): {pack}\n"
        if pack_delta > max_pack_differential:
            return False
        if m_amp_hours < min_cap:
            min_cap = m_amp_hours
        if m_amp_hours > max_cap:
            max_cap = m_amp_hours
    is_valid = (max_cap - min_cap) <= max_difference_between_packs
    if is_valid:
        print(success_message)
    return is_valid

def main(argv):
    series_count = None
    max_cell_difference_mah = None
    max_pack_difference_mah = None
    capacity_target = None
    filename = None
    verbose = False
    try:
        opts, args = getopt.getopt(argv, "hs:c:p:f:t:v", ["series_count=", "max_cell_difference_mah=", "max_pack_difference_mah=", "csv_file_name=", "capacity_target=", "verbose"])
    except getopt.GetoptError:
        print_usage()
        sys.exit(2)
    for opt, arg in opts:
        if opt == '-h':
            print_usage()
            sys.exit(2)
        elif opt in ("-s", "--series_count"):
            series_count = int(arg)
        elif opt in ("-t", "--capacity_target"):
            capacity_target = int(arg)
        elif opt in ("-c", "--max_cell_difference_mah"):
            max_cell_difference_mah = int(arg)
        elif opt in ("-p", "--max_pack_difference_mah"):
            max_pack_difference_mah = int(arg)
        elif opt in ("-f", "--csv_file_name"):
            filename = arg
        elif opt in ("-v", "--verbose"):
            verbose = True

    if series_count is None or max_cell_difference_mah is None or max_pack_difference_mah is None or filename is None:
        print_usage()
        sys.exit(2)
    if series_count <= 0 or max_cell_difference_mah <= 0 or max_pack_difference_mah <= 0:
        print("series_count and both capacity differences must be positive")
        sys.exit(2)
    capacities = load_csv(filename, verbose)
    if not capacities:
        print(f"No cell capacities found in {filename}")
        sys.exit(2)
    if capacity_target is None:
        # Compute the largest possible pack, given the max_pack_differential as a starting point if not specified
        capacity_target = find_pack_with_capacity(capacities, 0, len(capacities), max_cell_difference_mah, MAX_INT)[0]
    print(f"Computing {series_count}S battery with parallel packs differing by a maximum of {max_cell_difference_mah} mAh and series packs differing by a maximum of {max_pack_difference_mah} mAh. Initial capacity target is `{capacity_target}` mAh...")
    pack_cells(series_count, capacities, max_cell_difference_mah, max_pack_difference_mah, capacity_target, verbose)

def load_csv(filename, verbose):
    # Each line is an integer capacity. Blank lines and # comments are ignored.
    capacities = []
    with open(filename, 'r') as file:
        for line_number, line in enumerate(file, 1):
            text = line.strip()
            if not text or text.startswith('#'):
                continue
            try:
                value = int(text)
            except ValueError:
                raise ValueError(f"{filename}:{line_number}: expected an integer capacity, got {text!r}")
            if value <= 0:
                raise ValueError(f"{filename}:{line_number}: capacity must be positive, got {value}")
            capacities.append(value)
    capacities.sort(reverse=True)
    if verbose:
        print(f"Loaded {len(capacities)} capacities from CSV:")
        print(capacities)
    return capacities

def print_usage():
    print('Usage: packer.py --csv_file_name=<CSV file of capacities> --series_count=<number of cells in series> --max_cell_difference_mah=<maximum difference in capacity (mAh) between parallel cells> --max_pack_difference_mah=<maximum difference in capacity (mAh) between series packs>')
    print('Use `-v` or `--verbose` for verbose output')
    print('Example: python3 packer.py -csv_file_name=capacities.csv -s=14 --max_cell_difference_mah=100 --max_pack_difference_mah=2200')
    print('Example: python3 packer.py -f capacities.txt -s 14 -c 100 -p 2200')

if __name__ == "__main__":
    main(sys.argv[1:])
