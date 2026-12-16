// Main UI page for viewing, filtering, and refreshing service readiness scores
import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
} from '@material-ui/core';
import { Content, Header, Page } from '@backstage/core-components';
import { useApi } from '@backstage/frontend-plugin-api';
import { readinessApiRef, ServiceScore } from './api';

export function ReadinessPage() {
  const readinessApi = useApi(readinessApiRef);
  const [scores, setScores] = useState<ServiceScore[]>([]);
  const [filteredScores, setFilteredScores] = useState<ServiceScore[]>([]);
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);

  // Fetch service readiness scores whenever query filters change
  useEffect(() => {
    setLoading(true);
    readinessApi
      .getScores({ search, minScore })
      .then(data => {
        setScores((data as any).scores || []);
        setLoading(false);
      })
      .catch(err => {
        // eslint-disable-next-line no-console
        console.error('Failed to load readiness scores', err);
        setLoading(false);
      });
  }, [readinessApi, search, minScore]);

  // Keep the displayed rows synced with the selected status filter
  useEffect(() => {
    setFilteredScores(
      statusFilter === 'all'
        ? scores
        : scores.filter(item => item.status === statusFilter),
    );
  }, [scores, statusFilter]);

  // Periodically poll the scorecard API when auto-refresh is enabled
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      readinessApi.getScores({ search, minScore }).then(data => {
        setScores((data as any).scores || []);
        setRefreshCount(refreshCount + 1);
      });
    }, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh]);

  // Manually invalidate backend cache and reload current scores
  const handleRefresh = async () => {
    setLoading(true);
    await readinessApi.refreshScores();
    const data = await readinessApi.getScores({ search, minScore });
    setScores((data as any).scores || []);
    setRefreshCount(refreshCount + 1);
    setLoading(false);
  };

  return (
    <Page themeId="tool">
      <Header
        title="Service Readiness Scorecard"
        subtitle="Track production readiness standards across catalog components"
      />
      <Content>
        <Box
          display="flex"
          alignItems="center"
          mb={2}
          style={{ gap: 16, flexWrap: 'wrap' }}
        >
          <TextField
            label="Search services"
            variant="outlined"
            size="small"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <TextField
            label="Min score"
            variant="outlined"
            size="small"
            value={minScore}
            onChange={e => setMinScore(e.target.value)}
          />
          <TextField
            select
            label="Status"
            variant="outlined"
            size="small"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ minWidth: 140 }}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="pass">Pass</MenuItem>
            <MenuItem value="warn">Warn</MenuItem>
            <MenuItem value="fail">Fail</MenuItem>
          </TextField>
          <FormControlLabel
            control={
              <Switch
                checked={autoRefresh}
                onChange={e => setAutoRefresh(e.target.checked)}
                color="primary"
              />
            }
            label={`Auto-refresh (${refreshCount})`}
          />
          <Button
            variant="contained"
            color="primary"
            onClick={handleRefresh}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>
        {loading && <LinearProgress />}
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Service</TableCell>
                <TableCell>Owner</TableCell>
                <TableCell>System</TableCell>
                <TableCell>Tier</TableCell>
                <TableCell align="right">Score</TableCell>
                <TableCell align="right">Team Avg</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredScores.map((item, index) => (
                <TableRow key={index}>
                  <TableCell>{item.name}</TableCell>
                  <TableCell>{item.ownerDisplayName || item.owner}</TableCell>
                  <TableCell>{item.system || '-'}</TableCell>
                  <TableCell>{(item as any).tier || 'standard'}</TableCell>
                  <TableCell align="right">{item.score}%</TableCell>
                  <TableCell align="right">{item.teamAverage}%</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={item.status.toUpperCase()}
                      color={item.status === 'pass' ? 'primary' : 'default'}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Content>
    </Page>
  );
}
